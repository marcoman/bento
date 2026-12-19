import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { BEDROCK_MODELS } from '../src/chat/bedrockCatalog';
import { readBody, sendJson, type Middleware } from './http';

function awsBedrockEnv(): {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region: string;
} | null {
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const sessionToken = (process.env.AWS_SESSION_TOKEN || '').trim() || undefined;
  const region = (process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1').trim();
  if (!accessKeyId || !secretAccessKey) return null;
  return { accessKeyId, secretAccessKey, sessionToken, region };
}

/**
 * Curated Bedrock chat. Credentials stay in the server process.
 * Accepts long-lived keys or SSO-exported temps that include AWS_SESSION_TOKEN.
 */
export function createBedrockMiddleware(): Middleware {
  return (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/bedrock/models' && url !== '/api/bedrock/chat') {
      next();
      return;
    }

    const creds = awsBedrockEnv();
    if (!creds) {
      sendJson(res, 503, {
        error:
          'Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY (and AWS_SESSION_TOKEN for SSO), then restart the service.',
      });
      return;
    }

    if (url === '/api/bedrock/models' && req.method === 'GET') {
      sendJson(res, 200, { models: BEDROCK_MODELS });
      return;
    }

    if (url !== '/api/bedrock/chat' || req.method !== 'POST') {
      next();
      return;
    }

    void (async () => {
      try {
        const payload = JSON.parse(await readBody(req, 500_000)) as {
          modelId?: string;
          system?: string;
          messages?: { role?: string; content?: string }[];
        };
        const modelId = payload.modelId ?? '';
        if (!BEDROCK_MODELS.some((model) => model.id === modelId)) {
          sendJson(res, 400, { error: 'That Bedrock model is not in the curated list.' });
          return;
        }
        const messages = (payload.messages ?? [])
          .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
          .map((entry) => ({
            role: entry.role as 'user' | 'assistant',
            content: [{ text: String(entry.content ?? '') }],
          }));
        if (messages.length === 0) {
          sendJson(res, 400, { error: 'Bedrock needs at least one message.' });
          return;
        }

        const client = new BedrockRuntimeClient({
          region: creds.region,
          credentials: {
            accessKeyId: creds.accessKeyId,
            secretAccessKey: creds.secretAccessKey,
            ...(creds.sessionToken ? { sessionToken: creds.sessionToken } : {}),
          },
        });
        const response = await client.send(
          new ConverseCommand({
            modelId,
            system: payload.system ? [{ text: payload.system }] : undefined,
            messages,
            inferenceConfig: { maxTokens: 16384, temperature: 0.2 },
          })
        );
        const text = (response.output?.message?.content ?? [])
          .map((block) => ('text' in block ? block.text ?? '' : ''))
          .join('');
        sendJson(res, 200, {
          text,
          inputTokens: response.usage?.inputTokens,
          outputTokens: response.usage?.outputTokens,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Bedrock request failed.';
        sendJson(res, 502, { error: message });
      }
    })();
  };
}

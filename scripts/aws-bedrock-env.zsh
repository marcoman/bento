#!/usr/bin/env zsh
# Load Bedrock-ready AWS temps into the *current* shell.
#
# Must be sourced (a normal run cannot export into your terminal):
#   source scripts/aws-bedrock-env.zsh
#   source scripts/aws-bedrock-env.zsh --login   # also run aws sso login
#
# Expects AWS_PROFILE in the environment (e.g. from ~/.zshrc).
# Optional: AWS_REGION / AWS_DEFAULT_REGION (defaults to the profile region, else us-east-1).

emulate -L zsh

if [[ -z ${AWS_PROFILE:-} ]]; then
  print -u2 "AWS_PROFILE is unset. Export it (or add it to ~/.zshrc), then retry."
  return 1 2>/dev/null || exit 1
fi

local do_login=0
local arg
for arg in "$@"; do
  case "$arg" in
    --login | -l) do_login=1 ;;
    -h | --help)
      print "Usage: source scripts/aws-bedrock-env.zsh [--login]"
      print "Exports AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN for Bedrock."
      return 0 2>/dev/null || exit 0
      ;;
    *)
      print -u2 "Unknown option: $arg"
      return 1 2>/dev/null || exit 1
      ;;
  esac
done

if (( do_login )); then
  print "SSO login for profile: $AWS_PROFILE"
  aws sso login --profile "$AWS_PROFILE" || return $? 2>/dev/null || exit $?
fi

local exports
if ! exports="$(aws configure export-credentials --profile "$AWS_PROFILE" --format env 2>/dev/null)"; then
  print -u2 "Could not export credentials for profile '$AWS_PROFILE'."
  print -u2 "Try: source scripts/aws-bedrock-env.zsh --login"
  return 1 2>/dev/null || exit 1
fi

eval "$exports"

if [[ -z ${AWS_REGION:-} && -z ${AWS_DEFAULT_REGION:-} ]]; then
  export AWS_REGION="${AWS_REGION:-$(aws configure get region --profile "$AWS_PROFILE" 2>/dev/null || print us-east-1)}"
fi

print "Bedrock env ready (profile=$AWS_PROFILE region=${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-1}})."
print "Key id: ${AWS_ACCESS_KEY_ID[1,4]}…  expires: ${AWS_CREDENTIAL_EXPIRATION:-unknown}"
print "Then: npm run dev"

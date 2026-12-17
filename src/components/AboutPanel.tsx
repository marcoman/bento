import {
  ABOUT,
  ABOUT_AUTHOR,
  ABOUT_REPO_LABEL,
  ABOUT_REPO_URL,
  aboutVersionLabel,
} from '../data/about';

/** Drawer About tab: author, repo link, build SHA, and recent conventional commits. */
export function AboutPanel() {
  const version = aboutVersionLabel(ABOUT);

  return (
    <div className="about-panel">
      <h3 className="about-title">bento</h3>
      <p className="about-lede">
        Diagram assembler for software delivery workflows and LaunchDarkly overlays.
      </p>

      <dl className="about-meta">
        <div>
          <dt>Author</dt>
          <dd>{ABOUT_AUTHOR}</dd>
        </div>
        <div>
          <dt>Repository</dt>
          <dd>
            <a href={ABOUT_REPO_URL} target="_blank" rel="noreferrer">
              {ABOUT_REPO_LABEL}
            </a>
          </dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>
            <code className="about-version">{version}</code>
            <span className="about-version-note">git SHA at build time</span>
          </dd>
        </div>
      </dl>

      <h4 className="about-changelog-heading">Recent changes</h4>
      <div className="about-changelog" role="list" aria-label="Recent changes">
        {ABOUT.commits.map((entry) => (
          <article key={entry.hash} className="about-commit" role="listitem">
            <header className="about-commit-head">
              <code>{entry.hash}</code>
              <time dateTime={entry.date}>{entry.date}</time>
            </header>
            <p className="about-commit-subject">{entry.subject}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

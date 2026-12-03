'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { MessageKey } from '@/lib/i18n';
import { copyText } from '@/lib/clipboard';
import { LanguageSwitch, useI18n } from '@/components/I18n';
import { ThemeToggle } from '@/components/ThemeToggle';

const REPO = 'https://github.com/fgbona/OpenSonicX';
const MCP_COMMAND = 'claude mcp add opensonicx -- npx -y sonicake-opensonicx-mcp';
const DOCKER_COMMAND = 'docker compose up --build';
const IMG = (name: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/about/${name}.jpg`;

interface Feature {
  readonly image: string;
  readonly title: MessageKey;
  readonly text: MessageKey;
  readonly alt: MessageKey;
  readonly bullets?: readonly MessageKey[];
}
const FEATURES: readonly Feature[] = [
  { image: 'matribox-ai', title: 'site.ai.title', text: 'site.ai.text', alt: 'site.ai.alt', bullets: ['site.ai.b1', 'site.ai.b2', 'site.ai.b3'] },
  { image: 'matribox-clones', title: 'site.clones.title', text: 'site.clones.text', alt: 'site.clones.alt' },
  { image: 'matribox-controls', title: 'site.controls.title', text: 'site.controls.text', alt: 'site.controls.alt' },
];
const WORKSTATION: readonly (readonly [MessageKey, MessageKey])[] = [
  ['site.work.chain.title', 'site.work.chain.text'],
  ['site.work.knobs.title', 'site.work.knobs.text'],
  ['site.work.sync.title', 'site.work.sync.text'],
  ['site.work.safe.title', 'site.work.safe.text'],
];
const CHIPS: readonly MessageKey[] = ['site.chip.usb', 'site.chip.ble', 'site.chip.desktop', 'site.chip.mcp'];

function Shot({ name, alt, width = 1440, height = 900, eager = false }: { name: string; alt: string; width?: number; height?: number; eager?: boolean }) {
  return (
    <figure className="site-shot">
      {/* A plain img: the static export has no image optimiser (next.config images.unoptimized). */}
      <img src={IMG(name)} alt={alt} width={width} height={height} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" />
    </figure>
  );
}

/** A command to copy: the line is selectable text, the button puts it on the clipboard. */
function Command({ text }: { text: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const copy = async () => {
    if (!(await copyText(text))) return; // clipboard blocked: the text stays selectable
    setDone(true);
    setTimeout(() => setDone(false), 2000);
  };
  return (
    <div className="site-cmd">
      <code>{text}</code>
      <button type="button" className="site-copy" onClick={() => void copy()}>
        {done ? t('site.get.copied') : t('site.get.copy')}
      </button>
    </div>
  );
}

function External({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

export function ProjectPage() {
  const { t } = useI18n();

  return (
    <div className="site">
      {/* React puts it in the head, so the exported HTML carries the English title and the page follows the language. */}
      <title>{t('site.title')}</title>
      <a className="site-skip" href="#site-main">
        {t('site.skip')}
      </a>
      <header className="toolbar site-bar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            ◉
          </span>
          <span>OpenSonicX</span>
        </div>
        <div className="actions">
          <ThemeToggle />
          <LanguageSwitch />
          <Link href="/" target="_blank" rel="noopener" className="btn btn-primary site-bar-cta">
            {t('site.cta.open')}
          </Link>
        </div>
      </header>

      <main id="site-main">
        <section className="site-hero" aria-labelledby="site-h1">
          <div className="site-wrap site-hero-grid">
            <div className="site-hero-copy">
              <p className="site-eyebrow">{t('site.hero.eyebrow')}</p>
              <h1 id="site-h1">{t('site.hero.title')}</h1>
              <p className="site-lead">{t('site.hero.lead')}</p>
              <div className="site-cta">
                <Link href="/" target="_blank" rel="noopener" className="site-btn site-btn-primary">
                  {t('site.cta.open')}
                </Link>
                <External href={REPO} className="site-btn">
                  {t('site.cta.github')}
                </External>
                <External href={`${REPO}/releases/latest`} className="site-btn">
                  {t('site.cta.releases')}
                </External>
                <a href="#site-get" className="site-btn">
                  {t('site.cta.install')}
                </a>
              </div>
              <ul className="site-chips">
                {CHIPS.map((c) => (
                  <li key={c}>{t(c)}</li>
                ))}
              </ul>
              <p className="site-note">{t('site.hero.note')}</p>
            </div>
            <Shot name="matribox" alt={t('site.hero.alt')} eager />
          </div>
        </section>

        <section className="site-section" aria-labelledby="site-work">
          <div className="site-wrap">
            <h2 id="site-work">{t('site.work.title')}</h2>
            <p className="site-sub">{t('site.work.lead')}</p>
            <ul className="site-cards">
              {WORKSTATION.map(([title, text]) => (
                <li key={title} className="site-card">
                  <h3>{t(title)}</h3>
                  <p>{t(text)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="site-section site-section-alt" aria-labelledby="site-dock">
          <div className="site-wrap">
            <h2 id="site-dock">
              {t('site.dock.title')} <span className="site-badge">{t('site.dock.badge')}</span>
            </h2>
            {FEATURES.map((f, i) => (
              <article key={f.image} className={`site-feature${i % 2 ? ' site-feature-flip' : ''}`}>
                <div className="site-feature-copy">
                  <h3>{t(f.title)}</h3>
                  <p>{t(f.text)}</p>
                  {f.bullets && (
                    <ul className="site-bullets">
                      {f.bullets.map((b) => (
                        <li key={b}>{t(b)}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <Shot name={f.image} alt={t(f.alt)} />
              </article>
            ))}
            <article className="site-feature site-feature-phone">
              <div className="site-feature-copy">
                <h3>{t('site.backups.title')}</h3>
                <p>{t('site.backups.text')}</p>
                <h3 className="site-gap">{t('site.phone.title')}</h3>
                <p>{t('site.phone.text')}</p>
              </div>
              <Shot name="matribox-phone" alt={t('site.phone.alt')} width={390} height={844} />
            </article>
            <p className="site-note site-center">{t('site.shots')}</p>
          </div>
        </section>

        <section className="site-section" aria-labelledby="site-pedals">
          <div className="site-wrap">
            <h2 id="site-pedals">{t('site.pedals.title')}</h2>
            <div className="site-pedals">
              <article className="site-pedal">
                <p className="site-status site-status-ok">{t('site.pedals.mb.status')}</p>
                <h3>{t('site.pedals.mb.name')}</h3>
                <p>{t('site.pedals.mb.text')}</p>
              </article>
              <article className="site-pedal">
                <p className="site-status site-status-ok">{t('site.pedals.pm.status')}</p>
                <h3>{t('site.pedals.pm.name')}</h3>
                <p>{t('site.pedals.pm.text')}</p>
              </article>
              <article className="site-pedal">
                <p className="site-status site-status-ok">{t('site.pedals.sb.status')}</p>
                <h3>{t('site.pedals.sb.name')}</h3>
                <p>{t('site.pedals.sb.text')}</p>
              </article>
              <article className="site-pedal site-pedal-soon">
                <p className="site-status site-status-soon">{t('site.pedals.soon.status')}</p>
                <h3>{t('site.pedals.soon.name')}</h3>
                <p>{t('site.pedals.soon.text')}</p>
              </article>
            </div>
            <Shot name="pocket-master" alt={t('site.pedals.pm.alt')} />
            <p className="site-note">{t('site.pedals.browsers')}</p>
          </div>
        </section>

        <section className="site-section site-section-alt" aria-labelledby="site-privacy">
          <div className="site-wrap site-narrow">
            <h2 id="site-privacy">{t('site.privacy.title')}</h2>
            <p className="site-lead">{t('site.privacy.text')}</p>
          </div>
        </section>

        <section className="site-section" id="site-get" aria-labelledby="site-get-h">
          <div className="site-wrap">
            <h2 id="site-get-h">{t('site.get.title')}</h2>
            <div className="site-cards site-get">
              <div className="site-card">
                <h3>{t('site.get.web.title')}</h3>
                <p>{t('site.get.web.text')}</p>
                <Link href="/" target="_blank" rel="noopener" className="site-btn site-btn-primary">
                  {t('site.cta.open')}
                </Link>
              </div>
              <div className="site-card">
                <h3>{t('site.get.desktop.title')}</h3>
                <p>{t('site.get.desktop.text')}</p>
                <External href={`${REPO}/releases/latest`} className="site-btn">
                  {t('site.cta.releases')}
                </External>
              </div>
              <div className="site-card">
                <h3>{t('site.get.mcp.title')}</h3>
                <p>{t('site.get.mcp.text')}</p>
                <Command text={MCP_COMMAND} />
              </div>
              <div className="site-card">
                <h3>{t('site.get.docker.title')}</h3>
                <p>{t('site.get.docker.text')}</p>
                <Command text={DOCKER_COMMAND} />
              </div>
            </div>
          </div>
        </section>

        <section className="site-section site-section-alt" aria-labelledby="site-oss">
          <div className="site-wrap site-two">
            <div>
              <h2 id="site-oss">{t('site.oss.title')}</h2>
              <p>{t('site.oss.text')}</p>
              <p className="site-links">
                <External href={`${REPO}/blob/main/LICENSE`}>{t('site.oss.license')}</External>
                <External href={`${REPO}/blob/main/CONTRIBUTING.md`}>{t('site.oss.contribute')}</External>
                <External href={`${REPO}/blob/main/CHANGELOG.md`}>{t('site.oss.changelog')}</External>
              </p>
              <div className="site-cta">
                <External href="https://www.buymeacoffee.com/fgbona" className="site-btn site-btn-primary">
                  ☕ {t('site.oss.coffee')}
                </External>
              </div>
            </div>
            <div>
              <h2>{t('site.credits.title')}</h2>
              <p>{t('site.credits.text')}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-wrap">
          <p>{t('site.legal.unofficial')}</p>
          <p>{t('site.legal.based')}</p>
        </div>
      </footer>
    </div>
  );
}

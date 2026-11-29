import type { Metadata } from 'next';
import { ProjectPage } from '@/components/site/ProjectPage';
import { ABOUT_PATH, SITE_NAME, absoluteUrl, aboutMetadata } from '@/lib/seo';
import './about.css';

// The project page: static, served at <base path>/about, in the visitor's language (the editor's own i18n).
// The prerendered HTML and its link-preview tags are English; the page switches itself after hydration.
const { title, description } = aboutMetadata();

export const metadata: Metadata = {
  description,
  alternates: { canonical: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${ABOUT_PATH}` },
  openGraph: { title, description, siteName: SITE_NAME, type: 'website', url: absoluteUrl(ABOUT_PATH) },
  twitter: { card: 'summary_large_image', title, description },
};

export default function AboutPage() {
  return <ProjectPage />;
}

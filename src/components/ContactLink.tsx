import { Mail } from 'lucide-react';
import type { Lang } from '../types';

export const email = 'okafaji@gmail.com';

export function ContactLink({ lang, sidebar = false }: { lang: Lang; sidebar?: boolean }) {
  const subject = lang === 'ar' ? 'تواصل بخصوص أُوتُوا الْعِلْمَ' : 'Ootul Ilm feedback and support';
  return <a className={sidebar ? 'nav-item' : 'btn'} title={email}
    href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}>
    <span className="nav-item-main">
      <Mail size={17} aria-hidden="true" />
      <span>{lang === 'ar' ? 'تواصل معنا' : 'Contact us'}</span>
    </span>
  </a>;
}

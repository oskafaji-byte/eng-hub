import {DeviceCheck} from './DeviceCheck'
import { Training, type Topic } from './GuideTraining';
import { useState, useId, useRef, type ReactNode } from 'react';
import { CircleHelp, X } from 'lucide-react';
import type { Lang } from '../types';
import './guide.css';

export function GuideDialog({
  openTab,
  mayEdit,
  topic,
  welcome,
  lang,
  title,
  buttonLabel,
  iconOnly = true,
  className,
  children,
}: {
  openTab?:(tab:"day"|"review"|"tools"|"library")=>void;
  mayEdit?: boolean;
  topic: Topic;
  welcome?: boolean;
  lang: Lang;
  title: string;
  buttonLabel?: string;
  iconOnly?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const label = buttonLabel ?? (lang === 'ar' ? 'دليل الاستخدام' : 'User guide');

  return (
    <>
      <button
        type="button"
        className={`btn app-guide-button${iconOnly ? ' btn-icon' : ''}`}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          setOpened(true);
          dialog.current?.scrollTo(0, 0);
        }}
      >
        {welcome ? (
          <span>{label}</span>
        ) : (
          <>
            <CircleHelp size={17} aria-hidden="true" />
            {!iconOnly && <span>{label}</span>}
          </>
        )}
      </button>
      <dialog
        ref={dialog}
        onClose={e=>{if(e.target===e.currentTarget&&!e.currentTarget.open)setOpened(false)}}
        className={`app-guide${className ? ` ${className}` : ''}`}
        aria-labelledby={titleId}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        <header>
          <h2 id={titleId}>{title}</h2>
          <button
            className="btn btn-icon"
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label={lang === 'ar' ? 'إغلاق الدليل' : 'Close guide'}
            autoFocus
          >
            <X size={19} />
          </button>
        </header>
        {opened && topic==="program" && !welcome && <DeviceCheck lang={lang}/>}
        {opened && (
          <Training openTab={openTab?(tab)=>{dialog.current?.close();openTab(tab)}:undefined}
            mayEdit={mayEdit}
            key={lang + topic}
            lang={lang}
            topic={topic}
            initial={welcome ? 'listen' : 'read'}
          >
            {children}
          </Training>
        )}
      </dialog>
    </>
  );
}

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import styles from './ModalShared.module.css';

/** Usa a camada modal do navegador: captura o foco e permite fechar com Escape. */
export function ModalDialog({ title, icon, onDismiss, children }: React.PropsWithChildren<{
  title: string;
  icon?: React.ReactNode;
  onDismiss: () => void;
}>) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`${styles.modal} ${styles.nativeModal}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {icon}
          <span>{title}</span>
        </h2>
        <button type="button" className={styles.closeBtn} onClick={onDismiss} aria-label="Fechar">
          <X size={16} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
export function AccessDialog({
  title,
  description,
  icon,
  className,
  close,
  busy,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  close: () => void;
  busy?: boolean;
  children: React.ReactNode;
}) {
  const helpId = React.useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      className={className ? 'access-modal ' + className : 'access-modal'}
      aria-label={title}
      aria-describedby={description?helpId:undefined}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="access-title">
        <b>{icon}{title}</b>
        <button type="button" aria-label="بستن پنجره" disabled={busy} onClick={close}>
          <X size={18} />
        </button>
        {description&&<p className="dialog-help" id={helpId}>{description}</p>}
      </div>
      <div className="access-content">{children}</div>
    </dialog>
  );
}

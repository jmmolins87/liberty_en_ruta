import Image from "next/image";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";
import { useLayoutEffect, useRef } from "react";

type Props = {
  remove?: { url: string; position: number };
  uploading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function StoryConfirmation({ remove, uploading, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="confirm-title" aria-describedby="confirm-detail"
      onCancel={event => { event.preventDefault(); onCancel(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface-container-lowest p-6 text-on-surface shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-md">
      {remove && <Image src={remove.url} unoptimized={!isOptimizablePhotoUrl(remove.url)} alt="" width={128} height={96} sizes="128px" className="mb-4 h-24 w-32 rounded-lg object-contain bg-surface-container" />}
      <h2 id="confirm-title" className="font-headline text-headline-lg-mobile">
        {remove ? `¿Quitar la foto ${remove.position}?` : "¿Guardar los cambios?"}
      </h2>
      <p id="confirm-detail" className="mt-3 text-body-md text-on-surface-variant">
        {remove
          ? (remove.position === 1 ? "La siguiente foto será la portada. " : "") + "La foto se quitará del álbum cuando guardes los cambios."
          : uploading ? "Antes de guardar la historia, te enviaremos un código por correo para autorizar las fotos nuevas."
          : "La historia se actualizará en la web. El enlace seguirá siendo el mismo."}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button tabIndex={0} type="button" className="min-h-11 rounded-full border border-outline-variant px-4 text-label-lg text-primary" onClick={onCancel}>Cancelar</button>
        <button tabIndex={0} type="button" className={`min-h-11 rounded-full px-4 text-label-lg ${remove ? "bg-error text-on-error" : "bg-primary text-on-primary"}`}
          onClick={() => { dialog.current?.close(); onConfirm(); }}>
          {remove ? "Quitar foto" : "Guardar cambios"}
        </button>
      </div>
    </dialog>
  );
}

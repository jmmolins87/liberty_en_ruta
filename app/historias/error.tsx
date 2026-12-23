"use client";

export default function StoriesError({ retry }: { retry: () => void }) {
  return (
    <>
      <h1 role="alert" className="mb-gutter-md font-headline text-headline-lg">No se han podido cargar las historias</h1>
      <button tabIndex={0} type="button" onClick={retry} className="cursor-pointer rounded-full bg-primary text-on-primary text-label-lg px-gutter-lg py-gutter-sm hover:bg-primary-container">
        Volver a intentarlo
      </button>
    </>
  );
}

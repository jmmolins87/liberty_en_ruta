import Link from "next/link";

export default function MissingStory() {
  return (
    <>
      <h1 className="mb-gutter-md font-headline text-headline-lg">Historia no encontrada</h1>
      <Link tabIndex={0} href="/historias" className="text-primary text-label-lg underline underline-offset-4">Ver las historias publicadas</Link>
    </>
  );
}

import Link from 'next/link';

export default function NotFound() {
  return (
    <main>
      <h1>Not found</h1>
      <p>
        There is no content at this address. <Link href="/">The front page</Link>
      </p>
    </main>
  );
}

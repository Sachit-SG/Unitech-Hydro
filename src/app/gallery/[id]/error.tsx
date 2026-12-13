"use client";
import Link from "next/link";
export default function GalleryError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-3xl px-6 py-20"><h1 className="font-heading text-2xl text-brand-blue">Gallery temporarily unavailable</h1><p className="mt-4 text-steel">We could not load the current album. Please try again.</p><button onClick={reset} className="mt-5 rounded bg-brand-blue px-4 py-3 text-white">Try again</button><Link href="/gallery" className="ml-4 text-brand-blue underline">Back to gallery</Link></main>;
}

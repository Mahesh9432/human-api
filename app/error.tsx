"use client";
export default function ErrorBoundary({reset}:{error:Error;reset:()=>void}) {
  return <main className="loading-screen"><h1>Something went wrong</h1><button className="button button-primary" onClick={reset}>Try again</button></main>;
}

import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

// Web-only root HTML used during static rendering. It runs in Node, so it has no access to browser APIs.
export default function Root({ children }: { children: ReactNode; }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <meta name="theme-color" content="#D5FF52" />
        <title>VIBIN</title>
        {/* Keeps ScrollView behaviour on web close to native by disabling body scrolling. */}
        <ScrollViewStyleReset />
        {/* The app is light-only, so the page background is too; this avoids a dark flash before styles load. */}
        <style dangerouslySetInnerHTML={{ __html: 'body{background-color:#F8F8F3}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

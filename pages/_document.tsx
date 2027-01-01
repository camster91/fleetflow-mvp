import { Html, Head, Main, NextScript } from 'next/document'
import { siteUrl } from '../lib/siteUrl'

export default function Document() {
  // Link previews (Slack, iMessage, LinkedIn) only load share images from full addresses.
  const base = siteUrl()
  return (
    <Html lang="en">
      <Head>
        <link
          rel="preload"
          href="/fonts/familjen-grotesk-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />

        {/* Favicon */}
        <link rel="icon" type="image/x-icon" href="/brand/icons/favicon.ico" />
        <link rel="icon" type="image/png" sizes="32x32" href="/brand/icons/favicon-32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/brand/icons/favicon-16.png" />

        {/* Apple Touch Icon */}
        <link rel="apple-touch-icon" sizes="180x180" href="/brand/icons/apple-touch-icon.png" />

        {/* PWA Manifest */}
        <link rel="manifest" href="/manifest.json" />

        {/* Theme Color */}
        <meta name="theme-color" content="#0c2f29" />
        <meta name="msapplication-TileColor" content="#0c2f29" />

        {/* Open Graph / Social Media (og:type, title and description come from _app and each page) */}
        <meta property="og:site_name" content="Stopline" />
        <meta property="og:image" content={`${base}/brand/og-image.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="Stopline: fleet operations, organized." />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={`${base}/brand/twitter-card.png`} />
      </Head>
      <body className="font-sans antialiased bg-white">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}

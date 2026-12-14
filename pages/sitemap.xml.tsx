import type { GetServerSideProps } from 'next'
import { siteUrl, sitemapXml } from '../lib/siteUrl'

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'application/xml')
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate')
  res.write(sitemapXml(siteUrl()))
  res.end()
  return { props: {} }
}

export default function Sitemap() {
  return null
}

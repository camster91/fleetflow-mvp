import type { GetServerSideProps } from 'next'
import { robotsTxt, siteUrl } from '../lib/siteUrl'

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'text/plain')
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate')
  res.write(robotsTxt(siteUrl()))
  res.end()
  return { props: {} }
}

export default function Robots() {
  return null
}

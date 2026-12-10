// Worker-only packages are ESM and never run under Jest.
export const getCloudflareContext = () => ({ env: {} })
export class PrismaD1 {}

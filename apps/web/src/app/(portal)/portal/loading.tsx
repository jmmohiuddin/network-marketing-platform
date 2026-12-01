'use client'

import { PortalLoading } from '../../../features/portal/route-loading'

/** Shown inside the shell while a portal page loads (links do not prefetch). */
export default function PortalLoadingPage() {
  return <PortalLoading />
}

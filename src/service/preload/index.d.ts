import type { Svc } from './index'

declare global {
  interface Window {
    svc: Svc
  }
}

export {}

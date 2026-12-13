// A fake Google Play. Nothing here talks to Google. It records which calls were made (never the token itself).
import { type PlayClient, type PlayLookup, type PlayState, StoreUnavailable } from '../play.ts'

export class FakePlay implements PlayClient {
  purchases = new Map<string, { productId: string; state: PlayState; acknowledged: boolean }>()
  calls: { op: 'get' | 'ack'; productId: string }[] = []
  /** When true every call fails like an outage. */
  down = false
  /** When true acknowledge fails (but get works). */
  ackFails = false

  /** The person completes a purchase in the Play sheet. Returns the (fake) token the app would send. */
  buy(token = `tok-${crypto.randomUUID()}`, productId = 'remove_ads', state: PlayState = 'purchased') {
    this.purchases.set(token, { productId, state, acknowledged: false })
    return token
  }
  setState(token: string, state: PlayState) {
    this.purchases.get(token)!.state = state
  }
  count(op: 'get' | 'ack') {
    return this.calls.filter((c) => c.op === op).length
  }

  getProduct(productId: string, token: string): Promise<PlayLookup> {
    this.calls.push({ op: 'get', productId })
    if (this.down) return Promise.reject(new StoreUnavailable())
    const p = this.purchases.get(token)
    if (!p || p.productId !== productId) return Promise.resolve({ state: 'unknown', acknowledged: false })
    return Promise.resolve({ state: p.state, acknowledged: p.acknowledged })
  }
  acknowledge(productId: string, token: string): Promise<void> {
    this.calls.push({ op: 'ack', productId })
    if (this.down || this.ackFails) return Promise.reject(new StoreUnavailable())
    const p = this.purchases.get(token)
    if (p) p.acknowledged = true
    return Promise.resolve()
  }
}

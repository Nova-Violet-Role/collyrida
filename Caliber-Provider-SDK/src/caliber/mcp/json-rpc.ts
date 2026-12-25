// SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>
//
// SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2

// JSON-RPC 2.0 client — sends requests, matches responses by ID
import type { MCPMessage } from "./types.js"
import { MCPRequestError, MCPConnectionError } from "./errors.js"

export const JSONRPC_VERSION = "2.0" as const

export interface PendingRequest {
  readonly resolve: (result: unknown) => void
  readonly reject: (error: Error) => void
}

export class JsonRpcClient {
  private nextId = 1
  private readonly pending = new Map<number, PendingRequest>()

  createRequest(method: string, params?: Record<string, unknown>): MCPMessage {
    const id = this.nextId++
    return {
      jsonrpc: JSONRPC_VERSION,
      id,
      method,
      params,
    }
  }

  waitForResponse(id: number): Promise<unknown> {
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
    })
  }

  handleMessage(message: MCPMessage): void {
    if (message.id == null) return

    let id: number
    if (typeof message.id === "string") {
      if (!/^-?\d+$/.test(message.id)) return
      id = Number(message.id)
    } else {
      id = message.id
    }
    const pending = this.pending.get(id)
    if (!pending) return

    this.pending.delete(id)

    if (message.error) {
      pending.reject(
        new MCPRequestError(message.error.code, message.error.message),
      )
    } else {
      pending.resolve(message.result)
    }
  }

  async request(
    method: string,
    params: Record<string, unknown> | undefined,
    send: (msg: MCPMessage) => Promise<void>,
  ): Promise<unknown> {
    const msg = this.createRequest(method, params)
    const promise = this.waitForResponse(msg.id as number)
    await send(msg)
    return promise
  }

  clear(): void {
    for (const [, pending] of this.pending) {
      pending.reject(new MCPConnectionError("Connection closed"))
    }
    this.pending.clear()
  }
}

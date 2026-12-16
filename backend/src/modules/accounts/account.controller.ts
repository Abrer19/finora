import type { RequestHandler } from 'express'

export const getAccount: RequestHandler = (request, response) => {
  const account = request.account!
  response.status(200).json({ success: true, data: { account } })
}

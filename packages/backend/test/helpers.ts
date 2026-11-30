import type { Request, Response } from "express";
import { vi } from "vitest";

/** Minimal Express response double that records status and body. */
export const mockResponse = () => {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status: vi.fn(),
    json: vi.fn(),
    send: vi.fn(),
  };
  res.status.mockImplementation((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json.mockImplementation((body: unknown) => {
    res.body = body;
    return res;
  });
  res.send.mockImplementation((body: unknown) => {
    res.body = body;
    return res;
  });
  return res as typeof res & Response;
};

export const mockRequest = (overrides: Partial<Request> = {}) =>
  ({
    params: {},
    query: {},
    body: {},
    headers: {},
    ...overrides,
  }) as unknown as Request;

/**
 * Shared domain types for INNOVANTA 2.0.
 */

export type JourneyStage = 'IDEA' | 'CONNECT' | 'BUILD' | 'LAUNCH' | 'GROW';

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    requestId: string;
    details: ApiErrorDetail[];
  };
}

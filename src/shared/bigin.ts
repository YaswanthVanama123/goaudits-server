export interface BiginRecordRef {
  recordId: string;
  module: string;
}

export interface BiginConnectionStatus {
  configured: boolean;
  connected: boolean;
  apiDomain?: string;
  tokenExpiresAt?: string;
  message?: string;
}

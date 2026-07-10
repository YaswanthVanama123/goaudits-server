import { OAuthTokenModel } from '../db/models';

export interface BiginToken {
  accessToken?: string;
  apiDomain?: string;
  expiresAt?: Date;
}

export interface BiginTokenStore {
  get(): Promise<BiginToken | null>;
  set(data: { accessToken: string; apiDomain: string; expiresAt: Date }): Promise<void>;
}

export class MongoBiginTokenStore implements BiginTokenStore {
  async get(): Promise<BiginToken | null> {
    const doc = await OAuthTokenModel.findById('bigin');
    if (!doc) return null;
    return {
      accessToken: doc.accessToken ?? undefined,
      apiDomain: doc.apiDomain ?? undefined,
      expiresAt: doc.expiresAt ?? undefined,
    };
  }

  async set(data: { accessToken: string; apiDomain: string; expiresAt: Date }): Promise<void> {
    await OAuthTokenModel.findByIdAndUpdate(
      'bigin',
      { accessToken: data.accessToken, apiDomain: data.apiDomain, expiresAt: data.expiresAt },
      { upsert: true },
    );
  }
}

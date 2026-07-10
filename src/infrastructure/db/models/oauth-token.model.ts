import { Schema, model } from 'mongoose';

const oauthTokenSchema = new Schema(
  {
    _id: { type: String, default: 'bigin' },
    accessToken: { type: String },
    apiDomain: { type: String },
    expiresAt: { type: Date },
  },
  { timestamps: { createdAt: false, updatedAt: true }, versionKey: false },
);

export const OAuthTokenModel = model('OAuthToken', oauthTokenSchema, 'goaudits_oauthtokens');

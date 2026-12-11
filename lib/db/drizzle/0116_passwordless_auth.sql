ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE TABLE IF NOT EXISTS auth_email_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_index varchar(100) NOT NULL,
  token_hash varchar(128) NOT NULL,
  purpose varchar(16) NOT NULL,
  return_to text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_email_challenges_lookup_idx
  ON auth_email_challenges (email_index, created_at);
CREATE INDEX IF NOT EXISTS auth_email_challenges_expiry_idx
  ON auth_email_challenges (expires_at);

CREATE TABLE IF NOT EXISTS auth_passkeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id text NOT NULL,
  public_key text NOT NULL,
  counter integer NOT NULL DEFAULT 0,
  transports jsonb NOT NULL DEFAULT '[]'::jsonb,
  device_type varchar(32) NOT NULL,
  backed_up boolean NOT NULL DEFAULT false,
  name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS auth_passkeys_credential_id_unique_idx
  ON auth_passkeys (credential_id);
CREATE INDEX IF NOT EXISTS auth_passkeys_user_idx ON auth_passkeys (user_id);

CREATE TABLE IF NOT EXISTS auth_webauthn_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge text NOT NULL,
  challenge_index varchar(100) NOT NULL,
  purpose varchar(24) NOT NULL,
  user_id varchar REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS auth_webauthn_challenges_challenge_unique_idx
  ON auth_webauthn_challenges (challenge_index);
CREATE INDEX IF NOT EXISTS auth_webauthn_challenges_expiry_idx
  ON auth_webauthn_challenges (expires_at);

CREATE TABLE IF NOT EXISTS auth_google_states (
  state_hash varchar(64) PRIMARY KEY,
  nonce text NOT NULL,
  code_verifier text NOT NULL,
  return_to text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_google_states_expiry_idx ON auth_google_states (expires_at);

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  private readonly url: string;
  private readonly publishableKey: string;

  /** Reused across requests so the JWKS stays cached in memory. */
  private readonly verifierClient: SupabaseClient;

  constructor(config: ConfigService) {
    this.url = config.getOrThrow<string>('SUPABASE_URL');
    this.publishableKey = config.getOrThrow<string>('SUPABASE_PUBLISHABLE_KEY');

    this.verifierClient = createClient(this.url, this.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  verifier(): SupabaseClient {
    return this.verifierClient;
  }

  /**
   * A client acting as the calling user: PostgREST forwards the token to Postgres,
   * which then evaluates every RLS policy as that user. Built per request so
   * concurrent requests cannot observe each other's session.
   */
  forUser(accessToken: string): SupabaseClient {
    return createClient(this.url, this.publishableKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
}

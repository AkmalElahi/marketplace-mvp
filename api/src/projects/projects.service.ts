import { BadGatewayException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { PostgrestError } from '@supabase/supabase-js';
import { AuthUser } from '../common/auth/auth-user';
import { SupabaseService } from '../supabase/supabase.service';
import { ProjectResponseDto, ProjectRow, toProjectResponse } from './dto/project-response.dto';

const PROJECT_COLUMNS = 'id, company_id, title, status, created_at';

/** Minimal structural types for the builder methods used below, so that
 *  buildScopedQuery is testable without a live database. */
export interface QueryBuilderLike {
  select(columns: string): QueryBuilderLike;
  eq(column: string, value: unknown): QueryBuilderLike;
  order(column: string, options: { ascending: boolean }): QueryBuilderLike;
}

export interface ClientLike {
  from(table: string): QueryBuilderLike;
}


export function buildScopedQuery(client: ClientLike, user: AuthUser): QueryBuilderLike {
  const table = client.from('projects');

  switch (user.role) {
    case 'admin':
      return table.select(PROJECT_COLUMNS).order('created_at', { ascending: true });

    case 'company':
      return table
        .select(PROJECT_COLUMNS)
        .eq('company_id', user.id)
        .order('created_at', { ascending: true });

    case 'consultant':
      return table
        .select(`${PROJECT_COLUMNS}, project_assignments!inner(consultant_id)`)
        .eq('project_assignments.consultant_id', user.id)
        .order('created_at', { ascending: true });

    default: {
      const unreachable: never = user.role;
      throw new ForbiddenException({
        code: 'forbidden_role',
        message: `Unsupported role: ${String(unreachable)}`,
      });
    }
  }
}

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(private readonly supabase: SupabaseService) {}

  async listForUser(user: AuthUser): Promise<ProjectResponseDto[]> {
    const client = this.supabase.forUser(user.accessToken);

    const query = buildScopedQuery(client as unknown as ClientLike, user);

    const { data, error } = await (query as unknown as PromiseLike<{
      data: ProjectRow[] | null;
      error: PostgrestError | null;
    }>);

    if (error) {
      throw this.mapPostgrestError(error);
    }

    return (data ?? []).map(toProjectResponse);
  }

  private mapPostgrestError(error: PostgrestError): Error {
    if (error.code === '42501') {
      return new ForbiddenException({
        code: 'forbidden',
        message: 'You do not have access to this resource.',
      });
    }

    this.logger.error(
      `Supabase query failed (code=${error.code}): ${error.message}`,
      error.details ?? undefined,
    );

    return new BadGatewayException({
      code: 'upstream_error',
      message: 'Could not retrieve projects.',
    });
  }
}

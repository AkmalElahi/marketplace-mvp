import { AuthUser } from '../common/auth/auth-user';
import { buildScopedQuery, ClientLike, QueryBuilderLike } from './projects.service';
import { toProjectResponse } from './dto/project-response.dto';

class RecordingBuilder implements QueryBuilderLike {
  columns = '';
  readonly filters: Array<[string, unknown]> = [];

  select(columns: string): QueryBuilderLike {
    this.columns = columns;
    return this;
  }

  eq(column: string, value: unknown): QueryBuilderLike {
    this.filters.push([column, value]);
    return this;
  }

  order(): QueryBuilderLike {
    return this;
  }
}

function scopedFor(role: AuthUser['role'], id = 'user-1'): RecordingBuilder {
  const builder = new RecordingBuilder();
  const client: ClientLike = { from: () => builder };
  buildScopedQuery(client, { id, role, accessToken: 'token' });
  return builder;
}

// tests for buildScopedQuery and toProjectResponse are in the same file because they are small and don't need a live database.
describe('buildScopedQuery', () => {
  it('filters a company to its own projects', () => {
    expect(scopedFor('company', 'company-a').filters).toEqual([['company_id', 'company-a']]);
  });

  it('filters a consultant to assigned projects via an inner join', () => {
    const builder = scopedFor('consultant', 'consultant-x');

    // An optional embed would return unassigned projects with a null assignment.
    expect(builder.columns).toContain('project_assignments!inner(consultant_id)');
    expect(builder.filters).toEqual([
      ['project_assignments.consultant_id', 'consultant-x'],
    ]);
  });

  it('does not filter for an admin', () => {
    expect(scopedFor('admin').filters).toEqual([]);
  });
});

describe('toProjectResponse', () => {
  it('maps to camelCase and drops the join array', () => {
    const result = toProjectResponse({
      id: 'p1',
      company_id: 'c1',
      title: 'Alpha',
      status: 'submitted',
      created_at: '2026-01-01T00:00:00Z',
      project_assignments: [{ consultant_id: 'x1' }],
    });

    expect(result).toEqual({
      id: 'p1',
      companyId: 'c1',
      title: 'Alpha',
      status: 'submitted',
      createdAt: '2026-01-01T00:00:00Z',
    });
  });
});

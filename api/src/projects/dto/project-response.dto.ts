/** Shape of a row as selected from Postgres. */
export interface ProjectRow {
  id: string;
  company_id: string;
  title: string;
  status: string;
  created_at: string;
  project_assignments?: unknown;
}

/** What GET /projects actually returns. */
export interface ProjectResponseDto {
  id: string;
  companyId: string;
  title: string;
  status: string;
  createdAt: string;
}

/** Keeps the payload identical for every role: without this, the consultant query's
 *  `!inner` join would leak a nested project_assignments array into the response. */
export function toProjectResponse(row: ProjectRow): ProjectResponseDto {
  return {
    id: row.id,
    companyId: row.company_id,
    title: row.title,
    status: row.status,
    createdAt: row.created_at,
  };
}

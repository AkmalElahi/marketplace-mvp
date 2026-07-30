import { Controller, Get, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { SupabaseAuthGuard } from '../common/auth/supabase-auth.guard';
import { ProjectsService } from './projects.service';
import { ProjectResponseDto } from './dto/project-response.dto';

@Controller('projects')
@UseGuards(SupabaseAuthGuard, RolesGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}
  
  @Get()
  @Roles('company', 'consultant', 'admin')
  @HttpCode(HttpStatus.OK)
  async findAll(@CurrentUser() user: AuthUser): Promise<ProjectResponseDto[]> {
    return this.projectsService.listForUser(user);
  }
}

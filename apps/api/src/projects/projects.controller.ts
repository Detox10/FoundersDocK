import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  addProjectMemberSchema,
  createMilestoneSchema,
  createProjectSchema,
  createTaskSchema,
  discoveryQuerySchema,
  importGithubReposSchema,
  updateMilestoneSchema,
  updateTaskSchema,
  type AddProjectMemberInput,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type CreateTaskInput,
  type DiscoveryQuery,
  type ImportGithubReposInput,
  type UpdateMilestoneInput,
  type UpdateTaskInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ProjectsService } from './projects.service';

@Controller('projects')
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projectsService: ProjectsService) {}

  @Get()
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  listProjects(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery,
  ) {
    return this.projectsService.listProjects(query, user?.id);
  }

  @Get('github/repos')
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  listGithubRepos(
    @CurrentUser() user: AuthenticatedUser,
    @Query('username') username?: string,
  ) {
    return this.projectsService.listGithubRepos(user.id, username);
  }

  @Post('github/import')
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  importGithubRepos(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(importGithubReposSchema)) body: ImportGithubReposInput,
  ) {
    return this.projectsService.importGithubRepos(user.id, body);
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  getProject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.projectsService.getProjectById(id, user?.id);
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  createProject(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createProjectSchema)) body: CreateProjectInput,
  ) {
    return this.projectsService.createProject(user.id, body);
  }

  @Post(':id/members')
  @UseGuards(SessionAuthGuard)
  addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addProjectMemberSchema)) body: AddProjectMemberInput,
  ) {
    return this.projectsService.addMember(id, user.id, body);
  }

  @Delete(':id/members/:userId')
  @UseGuards(SessionAuthGuard)
  removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectsService.removeMember(id, targetUserId, user.id);
  }

  @Post(':id/tasks')
  @UseGuards(SessionAuthGuard)
  createTask(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTaskSchema)) body: CreateTaskInput,
  ) {
    return this.projectsService.createTask(id, user.id, body);
  }

  @Patch(':id/tasks/:taskId')
  @UseGuards(SessionAuthGuard)
  updateTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateTaskSchema)) body: UpdateTaskInput,
  ) {
    return this.projectsService.updateTask(id, taskId, user.id, body);
  }

  @Post(':id/milestones')
  @UseGuards(SessionAuthGuard)
  createMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createMilestoneSchema)) body: CreateMilestoneInput,
  ) {
    return this.projectsService.createMilestone(id, user.id, body);
  }

  @Patch(':id/milestones/:milestoneId')
  @UseGuards(SessionAuthGuard)
  updateMilestone(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateMilestoneSchema)) body: UpdateMilestoneInput,
  ) {
    return this.projectsService.updateMilestone(id, milestoneId, user.id, body);
  }
}

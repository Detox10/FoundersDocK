import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { searchQuerySchema, type SearchQuery } from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(@Inject(SearchService) private readonly searchService: SearchService) {}

  @Get()
  @UseGuards(OptionalAuthGuard)
  search(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: SearchQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.searchService.search(query, user?.id);
  }
}

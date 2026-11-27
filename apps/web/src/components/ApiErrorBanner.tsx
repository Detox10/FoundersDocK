import { AuthPromptCard, StateNotice } from '@innovanta/ui';
import { formatApiError, isAuthRequiredError, isNetworkOfflineError } from '../lib/api';

export function ApiErrorBanner({
  error,
  title = 'Notice',
}: {
  error: unknown;
  title?: string;
}) {
  if (!error) return null;

  if (isAuthRequiredError(error)) {
    return <AuthPromptCard />;
  }

  if (isNetworkOfflineError(error)) {
    return (
      <StateNotice
        kind="error"
        title="Backend service is starting up or unreachable"
        description="Please retry in a moment."
      />
    );
  }

  return <StateNotice kind="error" title={title} description={formatApiError(error)} />;
}

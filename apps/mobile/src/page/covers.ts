// The answer to the page's `cover`: the picture itself, so that the page never learns where a file
// is (spec/interfaces.md, "The bridge").
import { File } from 'expo-file-system';
import { reportProblem } from '../report';

/**
 * The `data:` address of the JPEG at `uri`, a cover as the library keeps one. Null for no file, and
 * for one that can't be read. Never throws.
 */
export async function coverData(uri: string | undefined): Promise<string | null> {
  if (!uri) return null;
  try {
    return `data:image/jpeg;base64,${await new File(uri).base64()}`;
  } catch {
    // The error's text can hold a path, so only a code goes on.
    reportProblem({ code: 'read-failed', format: 'jpg' });
    return null;
  }
}

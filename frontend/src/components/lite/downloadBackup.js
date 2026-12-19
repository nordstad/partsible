import { backupExport } from '../../runtime/localBackend';
import { markExported } from '../../runtime/dataSafety';
import { track } from '../../utils/analytics';

export async function downloadBackup() {
  const backup = await backupExport();
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `partsible-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  markExported();
  track('project_exported');
}

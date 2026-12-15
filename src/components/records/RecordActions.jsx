import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { recordEditing } from '../../pages/records/recordConfig.js';
import { RecordEditor } from './RecordEditor.jsx';
import { VehicleDetailsModal } from './VehicleDetailsModal.jsx';
import { ConfirmDialog } from '../ui.jsx';

export function RecordActions({ endpoint, row, canManageVehicles = false }) {
  const qc = useQueryClient();
  const config = recordEditing[endpoint];
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const refresh = () => {
    qc.invalidateQueries({ queryKey: [endpoint] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const remove = useMutation({
    mutationFn: () => api.delete(`/records/${config.resource}/${row._id}`),
    onSuccess: () => {
      refresh();
      setConfirmingDelete(false);
    },
    onError: (error) =>
      setDeleteError(error.response?.data?.error?.message || 'Unable to delete this record.'),
  });
  if (!config) return null;
  const destroy = () => { setDeleteError(''); setConfirmingDelete(true); };
  return (
    <>
      <div className="flex items-center gap-2">
        {endpoint === 'vehicles' && (
          <button
            type="button"
            className="icon-btn"
            title="View vehicle details and images"
            aria-label={`View ${row.registration || 'vehicle'} details`}
            onClick={() => setViewing(true)}
          >
            <Eye size={15} />
          </button>
        )}
        <button className="icon-btn" title="Edit" onClick={() => setEditing(true)}>
          <Pencil size={15} />
        </button>
        <button
          className="icon-btn icon-btn-danger"
          title="Delete"
          onClick={destroy}
          disabled={remove.isPending}
        >
          <Trash2 size={15} />
        </button>
      </div>
      {viewing && (
        <VehicleDetailsModal
          row={row}
          close={() => setViewing(false)}
          canManageVehicles={canManageVehicles}
        />
      )}
      {editing &&
        createPortal(
          <RecordEditor config={config} row={row} close={() => setEditing(false)} saved={refresh} />,
          document.body
        )}
      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this record?"
        message="This record will be permanently deleted. This cannot be undone."
        confirm="Delete record"
        danger
        disabled={remove.isPending}
        error={deleteError}
        onCancel={() => { setConfirmingDelete(false); setDeleteError(''); }}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

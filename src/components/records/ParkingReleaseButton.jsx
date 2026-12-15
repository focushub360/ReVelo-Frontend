import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { InputDialog } from '../ui.jsx';

export function ParkingReleaseButton({ row }) {
  const qc = useQueryClient();
  const [releaseError, setReleaseError] = useState('');
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);
  const [releaseReason, setReleaseReason] = useState('Vehicle departed parking yard');
  const release = useMutation({
    mutationFn: ({ vehicle, reason }) => api.post('/parking/release', { vehicle, reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['parking/slots'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['vehicles'] });
      setReleaseDialogOpen(false);
    },
    onError: (error) =>
      setReleaseError(error.response?.data?.error?.message || 'Unable to release this vehicle.'),
  });
  const releaseVehicle = () => {
    setReleaseError('');
    setReleaseReason('Vehicle departed parking yard');
    setReleaseDialogOpen(true);
  };
  const submitRelease = () => {
    if (!releaseReason.trim()) {
      setReleaseError('Enter a reason for releasing this vehicle.');
      return;
    }
    release.mutate({
      vehicle: row.activeVehicle?._id || row.activeVehicle?.id,
      reason: releaseReason.trim(),
    });
  };
  if (
    row.status !== 'Occupied' ||
    !(row.activeVehicle?._id || row.activeVehicle?.id)
  ) return null;
  return (
    <div className="mt-3 border-t border-current/10 pt-3">
      <button
        type="button"
        className="btn-secondary w-full justify-center border-red-200 bg-white/80 px-3 py-2 text-xs font-semibold text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800"
        title="Release this vehicle and make the space available"
        onClick={releaseVehicle}
        disabled={release.isPending}
      >
        {release.isPending ? 'Releasing vehicle…' : 'Release vehicle'}
      </button>
      {releaseError && !releaseDialogOpen && (
        <p role="alert" className="mt-2 text-xs leading-5 text-red-700">
          {releaseError}
        </p>
      )}
      <InputDialog
        open={releaseDialogOpen}
        title="Release vehicle?"
        message={`Release ${row.activeVehicle?.registration || 'this vehicle'} from ${row.code}? The slot will become available.`}
        label="Reason for releasing this vehicle"
        value={releaseReason}
        onChange={(value) => { setReleaseReason(value); setReleaseError(''); }}
        confirm={release.isPending ? 'Releasing…' : 'Release vehicle'}
        disabled={release.isPending}
        error={releaseError}
        onCancel={() => { setReleaseDialogOpen(false); setReleaseError(''); }}
        onConfirm={submitRelease}
      />
    </div>
  );
}

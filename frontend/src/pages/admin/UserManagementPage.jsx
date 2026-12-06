import { useState } from 'react'
import { Box, Button, MenuItem, TextField, Tooltip } from '@mui/material'
import UserForm from './UserForm.jsx'
import { FilterBar, FilterDropdown, PageHeader, Pager, SearchBar, StatusBadge } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { ConfirmationDialog, Modal } from '../../components/common/Dialogs.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { usePaged } from '../../hooks/usePaged.js'
import { adminApi } from '../../services/index.js'
import { DEPARTMENTS, ROLES } from '../../utils/constants.js'
import { titleCase } from '../../utils/format.js'

function Users({ users, onRole, onToggle }) {
  const { user: me } = useAuth()
  const toast = useToast()
  const [f, setF] = useState({ q: '', role: '', department: '', status: '' })
  const term = f.q.toLowerCase()
  const shown = users.filter((u) => (!term || `${u.name} ${u.email} ${u.usn || ''}`.toLowerCase().includes(term))
    && (!f.role || u.role === f.role) && (!f.department || u.department === f.department)
    && (!f.status || (u.isActive ? 'enabled' : 'disabled') === f.status))
  const { page, pages, setPage, slice } = usePaged(shown, 15)
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setPage(1) }
  const copy = (id) => navigator.clipboard?.writeText(id).then(() => toast.success('User ID copied.'), () => toast.error('Could not copy.'))

  return (
    <>
      <FilterBar>
        <SearchBar value={f.q} onChange={set('q')} placeholder="Search name, email or USN" />
        <FilterDropdown label="Role" value={f.role} onChange={set('role')} options={ROLES} />
        <FilterDropdown label="Department" value={f.department} onChange={set('department')} options={DEPARTMENTS.map((d) => [d, d])} />
        <FilterDropdown label="Account status" value={f.status} onChange={set('status')} options={[['enabled', 'Active'], ['disabled', 'Deactivated']]} />
      </FilterBar>
      <DataTable rows={slice} emptyTitle="No users match" columns={[
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        {
          key: 'role', label: 'Role',
          render: (u) => (
            <TextField select value={u.role} disabled={u._id === me.id} onChange={(e) => onRole(u, e.target.value)}
              slotProps={{ htmlInput: { 'aria-label': `Role of ${u.name}` } }} sx={{ minWidth: 130 }}>
              {ROLES.map((r) => <MenuItem key={r} value={r}>{titleCase(r)}</MenuItem>)}
            </TextField>
          ),
        },
        { key: 'department', label: 'Department' },
        { key: 'status', label: 'Status', render: (u) => <StatusBadge status={u.isActive ? 'enabled' : 'disabled'} /> },
        {
          key: 'actions', label: 'Actions',
          render: (u) => (
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <Tooltip title="Used to assign scanning volunteers"><Button size="small" onClick={() => copy(u._id)}>Copy ID</Button></Tooltip>
              <Button size="small" color={u.isActive ? 'error' : 'primary'} disabled={u._id === me.id} onClick={() => onToggle(u)}>{u.isActive ? 'Deactivate' : 'Activate'}</Button>
            </Box>
          ),
        },
      ]} />
      <Pager page={page} pages={pages} onChange={setPage} />
    </>
  )
}

export default function UserManagementPage() {
  const toast = useToast()
  const state = useAsync(() => adminApi.allUsers(), [])
  const [dialog, setDialog] = useState(null)
  const [adding, setAdding] = useState(false)

  const change = (u, body, title, message, danger) => setDialog({
    title, message, danger,
    onConfirm: async () => { await adminApi.updateUser(u._id, body); toast.success('User updated.'); state.reload() },
  })

  return (
    <>
      <PageHeader title="User Management" actions={<Button variant="contained" onClick={() => setAdding(true)}>Add user</Button>} />
      <AsyncView state={state}>
        {(users) => <Users users={users}
          onRole={(u, role) => change(u, { role }, 'Change role?', `${u.name} will become ${titleCase(role)}.`)}
          onToggle={(u) => change(u, { isActive: !u.isActive }, u.isActive ? 'Deactivate account?' : 'Activate account?',
            `${u.name} ${u.isActive ? 'will no longer be able to sign in.' : 'will be able to sign in again.'}`, u.isActive)} />}
      </AsyncView>
      <Modal open={adding} title="Add user" onClose={() => setAdding(false)}>
        {adding && <UserForm onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); toast.success('User created.'); state.reload() }} />}
      </Modal>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}

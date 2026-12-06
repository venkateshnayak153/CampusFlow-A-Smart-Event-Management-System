import { Box, Card, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useMediaQuery, useTheme } from '@mui/material'
import { EmptyState } from './Feedback.jsx'

/**
 * columns: [{ key, label, render?(row) }]. Below the `sm` breakpoint rows become stacked cards.
 */
export default function DataTable({ columns, rows, getKey = (r) => r.id || r._id, emptyTitle = 'Nothing to show' }) {
  const theme = useTheme()
  const mobile = useMediaQuery(theme.breakpoints.down('sm'))
  if (!rows.length) return <EmptyState title={emptyTitle} />
  const cell = (col, row) => (col.render ? col.render(row) : row[col.key] ?? '—')

  if (mobile) {
    return (
      <Box sx={{ display: 'grid', gap: 1.5 }}>
        {rows.map((row) => (
          <Card key={getKey(row)} sx={{ p: 2 }}>
            {columns.map((col) => (
              <Box key={col.key} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5 }}>
                <Typography variant="body2" color="text.secondary">{col.label}</Typography>
                <Box sx={{ textAlign: 'right', overflowWrap: 'anywhere', typography: 'body2' }}>{cell(col, row)}</Box>
              </Box>
            ))}
          </Card>
        ))}
      </Box>
    )
  }
  return (
    <Card>
      <TableContainer>
        <Table size="small">
          <TableHead><TableRow>{columns.map((c) => <TableCell key={c.key}>{c.label}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={getKey(row)} hover>
                {columns.map((c) => <TableCell key={c.key} sx={{ py: 1.25 }}>{cell(c, row)}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  )
}

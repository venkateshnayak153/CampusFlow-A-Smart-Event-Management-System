import { Link } from 'react-router-dom'
import { Button, Container } from '@mui/material'
import { EmptyState } from '../../components/common/Feedback.jsx'

export default function NotFoundPage() {
  return (
    <Container maxWidth="sm" sx={{ py: 8 }}>
      <EmptyState title="Page not found" message="The page you were looking for does not exist."
        action={<Button component={Link} to="/" variant="contained">Go home</Button>} />
    </Container>
  )
}

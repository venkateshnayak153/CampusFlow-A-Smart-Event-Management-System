import { Box, Card, CardContent, Typography } from '@mui/material'

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', px: 2, py: 6 }}>
      <Card sx={{ width: '100%', maxWidth: 520 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Typography variant="h4" component="h1">{title}</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>{subtitle}</Typography>
          {children}
        </CardContent>
      </Card>
    </Box>
  )
}

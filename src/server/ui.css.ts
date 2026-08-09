import { globalStyle } from "@vanilla-extract/css";

globalStyle('#vars > *', {
  display: 'flex',
  columnGap: '8px',
  alignItems: 'center',
});

globalStyle('#icons', {
  display: 'flex',
  flexDirection: 'row',
  flexWrap: 'wrap',
  margin: '16px',
  padding: '16px',
  gap: '16px',
  fontSize: '48px',
  border: '1px solid hsl(0 0% 0% / 25%)',
  background: '#333',
  color: '#ccc',
});

globalStyle('#icons > *', {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  rowGap: '8px',
});

globalStyle('#icons > * > strong', {
  fontSize: '12px',
  display: 'none',
});

globalStyle('#icons > * > svg', {
  fontSize: '48px',
});

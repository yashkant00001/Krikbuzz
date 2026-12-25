export function profile() {
  let id = localStorage.getItem('krikbuzz-demo-id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('krikbuzz-demo-id', id);
  }
  return id;
}

import { Editor } from './Editor';
import { Library } from './Library';
import { useRoute } from './route';

export function App() {
  const route = useRoute();
  return route.view === 'editor' ? <Editor id={route.id} section={route.section} /> : <Library />;
}

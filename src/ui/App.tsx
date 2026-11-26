import { Editor } from './Editor';
import { InteriorPage } from './Interior';
import { Library } from './Library';
import { useRoute } from './route';
import { SetPage } from './SetPage';

export function App() {
  const route = useRoute();
  if (route.view === 'editor') return <Editor id={route.id} section={route.section} />;
  if (route.view === 'interior') return <InteriorPage id={route.id} tab={route.tab} />;
  if (route.view === 'set') return <SetPage id={route.id} />;
  return <Library />;
}

import { ColophonStudio } from './ColophonStudio';
import { Editor } from './Editor';
import { Global } from './Global';
import { InteriorPage } from './Interior';
import { Library } from './Library';
import { useRoute } from './route';
import { SetPage } from './SetPage';

export function App() {
  const route = useRoute();
  const page = route.view === 'editor' ? <Editor id={route.id} section={route.section} />
    : route.view === 'interior' ? <InteriorPage id={route.id} tab={route.tab} />
    : route.view === 'set' ? <SetPage id={route.id} />
    : route.view === 'colophon' ? <ColophonStudio id={route.id} />
    : <Library />;
  return <>{page}<Global /></>;
}

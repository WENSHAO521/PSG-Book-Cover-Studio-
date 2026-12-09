// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {createProject} from '../src/core/project';
import {ImageExport} from '../src/ui/ImageExport';
import {renderToImage,downloadDataUrl} from '../src/ui/snapshot';
vi.mock('../src/ui/snapshot',()=>({renderToImage:vi.fn(),downloadDataUrl:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('checks preserved cover SlotFont before any fallback layout is captured',async()=>{
  const project=createProject('sample');
  project.style.coverType={...project.style.coverType,fonts:{subtitle:{font:'online:v:test-serif:5.3.1'}}} as NonNullable<typeof project.style.coverType>;
  render(<ImageExport project={project} volume={0}/>);
  fireEvent.click(screen.getByRole('button',{name:'800 px'}));
  expect((await screen.findByRole('alert')).textContent).toContain('固定版本線上字體尚未完成正式輸出驗收');
  expect(renderToImage).not.toHaveBeenCalled();
  expect(downloadDataUrl).not.toHaveBeenCalled();
});

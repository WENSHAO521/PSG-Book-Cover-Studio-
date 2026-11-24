export function mountLibrary(container,{books,sample,t,actions,preview}){
  const make=(tag,caption)=>{const element=document.createElement(tag);if(caption)element.textContent=caption;return element;};
  const control=(key,action)=>{
    const button=make('button',t(key));button.type='button';
    button.addEventListener('click',()=>Promise.resolve().then(action).catch(actions.error));return button;
  };
  const heading=make('h1',t('catalog')), command=make('div');command.className='library-commands';
  command.append(control('newBlank',actions.create),control('open',actions.import),control('viewSample',actions.sample));
  command.firstElementChild.className='library-primary';
  const header=make('div');header.className='library-heading';header.append(heading,command);
  const filters=make('div');filters.className='library-filters';
  const search=make('input');search.type='search';search.placeholder=t('searchBooks');search.setAttribute('aria-label',t('searchBooks'));
  const scope=make('select');scope.setAttribute('aria-label',t('filterBooks'));
  for(const key of ['active','archived','trash']){
    const option=make('option',t(key));option.value=key;scope.append(option);
  }
  const sort=make('select');sort.setAttribute('aria-label',t('sortBooks'));
  for(const key of ['recent','title']){
    const option=make('option',t(key));option.value=key;sort.append(option);
  }
  const style=make('select');style.setAttribute('aria-label',t('libraryLayout'));
  for(const key of ['gridView','listView']){
    const option=make('option',t(key));option.value=key;style.append(option);
  }
  filters.append(search,scope,sort,style);
  const gallery=make('div');
  const title=record=>(record.project.title??sample.project.title).trim()||t('untitledProject');
  const draw=()=>{
    gallery.className='library-gallery '+style.value;
    gallery.replaceChildren();
    const query=search.value.trim().toLocaleLowerCase();
    const candidates=[...(scope.value==='active'?[sample]:[]),...books]
      .filter(book=>book.status===scope.value)
      .filter(book=>[title(book),...book.project.authors.map(author=>author.name)].join(' ').toLocaleLowerCase().includes(query))
      .sort((a,b)=>sort.value==='title'?title(a).localeCompare(title(b)):b.updated-a.updated);
    if(!candidates.length){gallery.append(make('p',t('noBooks')));return;}
    for(const book of candidates){
      const article=make('article'),details=make('div'),name=make('h2',title(book));
      const summary=book.project.authors.map(author=>author.name).filter(Boolean).slice(0,4).join('、');
      const thumb=make('div');thumb.className='library-proof';preview(thumb,book.project,title(book));
      details.append(name);
      if(summary)details.append(make('p',summary));
      details.append(make('p',book.sample?t('viewSample'):new Date(book.updated).toLocaleString()));
      const tools=make('div');tools.className='library-commands';
      if(book.sample)tools.append(control('open',actions.sample));
      else if(book.status==='active'){
        tools.append(control('open',()=>actions.open(book)),control('duplicateBook',()=>actions.duplicate(book)),
          control('renameBook',()=>actions.rename(book)),control('archived',()=>actions.status(book,'archived')),
          control('trash',()=>actions.status(book,'trash')));
      }else tools.append(control('restoreBook',()=>actions.status(book,'active')));
      details.append(tools);
      if(book.versions?.length){
        const versions=make('details');versions.className='library-history';
        versions.append(make('summary',t('versions')));
        for(const prior of book.versions)versions.append(control(new Date(prior.at).toLocaleString(),()=>actions.restore(prior)));
        details.append(versions);
      }
      article.append(thumb,details);gallery.append(article);
    }
  };
  search.oninput=draw;scope.onchange=draw;sort.onchange=draw;style.onchange=draw;
  container.replaceChildren(header,filters,gallery);draw();
}

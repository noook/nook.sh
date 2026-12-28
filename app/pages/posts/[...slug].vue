<script setup lang="ts">
const route = useRoute()

const { data: post } = await useAsyncData(`post-${route.path}`, () => {
  return queryCollection('posts').path(route.path).first()
})

// Drafts 404 in production even via direct URL, but stay reachable on
// Cloudflare preview deploys - see nuxt.config.ts runtimeConfig.showDrafts
// and blog.vue for the listing-side filter. Mock posts 404 everywhere
// except local `nuxt dev`, including preview deploys - stricter than
// drafts, since mock content is fake example data, not something in
// progress toward being real.
const { public: { showDrafts } } = useRuntimeConfig()
if (!post.value || (post.value.mock && !import.meta.dev) || (post.value.draft && !showDrafts)) {
  throw createError({ statusCode: 404, statusMessage: 'Post not found' })
}

useHead({
  title: post.value.title,
  // Post titles already read as a complete sentence/headline on their own
  // ("Fixing a type lie in ...") - appending the global " — Neil Richter"
  // site suffix (see nuxt.config.ts app.head.titleTemplate) pushes long
  // post titles past Google's ~60 char search-snippet guidance for no
  // real benefit here. Other pages (Blog, About, home) keep the suffix -
  // their titles are short generic labels that need the brand context.
  titleTemplate: '%s',
  meta: [
    { name: 'description', content: post.value.description },
  ],
  link: [
    { rel: 'canonical', href: `${useSiteConfig().url.replace(/\/$/, '')}${route.path}` },
  ],
})
useSeoMeta({
  ogTitle: post.value.title,
  ogDescription: post.value.description,
})
// Per-post custom OG cards: the Spotify SDK type-lie post, and the
// Bluesky/AT Proto federated-network post; everything else gets the
// generic Default card. Swap/extend this to a frontmatter-driven lookup
// if more posts get bespoke OG art later.
if (route.path === '/posts/spotify-sdk-search-types') {
  defineOgImage('TypeCard', { title: post.value.title })
}
else if (route.path === '/posts/nuxt-auth-utils-bluesky-atproto') {
  defineOgImage('AtprotoNetwork', { title: post.value.title })
}
else {
  defineOgImage('Default', { title: post.value.title })
}

// The project this post is about, if any (frontmatter `project: <slug>`).
const { data: postProject } = await useAsyncData(`post-project-${route.path}`, () =>
  post.value?.project
    ? queryCollection('projects').path(`/projects/${post.value.project}`).select('title', 'path').first()
    : Promise.resolve(null))

// Previous / next post, newest first like /blog. Hidden posts (drafts
// outside preview deploys, mock posts outside dev) are never offered.
const { data: surround } = await useAsyncData(`post-surround-${route.path}`, () => {
  let query = queryCollectionItemSurroundings('posts', route.path, { fields: ['title', 'description'] })
    .order('date', 'DESC')
  if (!showDrafts) query = query.where('draft', '=', false)
  if (!import.meta.dev) query = query.where('mock', '=', false)
  return query
})
// Surroundings come back as [previous, next] in list order: the newer
// post first, then the older one.
const newer = computed(() => surround.value?.[0] ?? null)
const older = computed(() => surround.value?.[1] ?? null)

// Shared-element view transitions: see app/composables/useViewTransitionName.ts
// for the full explanation. Same name (keyed by route.path, matching
// post.path there) on the hero image/title here as on the listing card
// makes the browser morph between them on navigation instead of
// cross-fading the whole page.
const { transitionStyle } = useViewTransitionName()
const imageTransitionStyle = computed(() => transitionStyle('post-image', route.path))
const titleTransitionStyle = computed(() => transitionStyle('post-title', route.path))
</script>

<template>
  <article
    v-if="post"
    class="max-w-3xl mx-auto"
  >
    <!-- Back button -->
    <NuxtLink
      to="/blog"
      class="inline-flex items-center gap-2 text-sm text-muted hover:text-primary-500 mb-8"
    >
      <UIcon name="i-heroicons-arrow-left" />
      Back to Blog
    </NuxtLink>

    <!-- Hero image -->
    <div
      v-if="post.image"
      class="aspect-video rounded-lg overflow-hidden mb-8 relative ring ring-default dark:ring-0"
    >
      <NuxtImg
        :src="post.image"
        :alt="post.title"
        class="w-full h-full object-cover dark:hidden"
        :style="imageTransitionStyle"
      />
      <NuxtImg
        v-if="post.imageDark"
        :src="post.imageDark"
        :alt="post.title"
        class="w-full h-full object-cover hidden dark:block"
        :style="imageTransitionStyle"
      />
    </div>

    <!-- Post Header -->
    <div class="mb-8">
      <div
        v-if="!Number.isNaN(new Date(post.date).getTime())"
        class="mb-4"
      >
        <span class="text-sm text-dimmed">
          {{ new Date(post.date).toLocaleDateString() }}
        </span>
        <template v-if="postProject">
          <span class="mx-1.5 text-dimmed">ㆍ</span>
          <NuxtLink
            :to="postProject.path"
            class="font-mono text-xs text-primary hover:underline underline-offset-4"
          >project: {{ postProject.title }} →</NuxtLink>
        </template>
      </div>
      <h1
        class="text-4xl font-bold mb-4"
        :style="titleTransitionStyle"
      >
        {{ post.title }}
      </h1>
      <p class="text-xl text-muted">
        {{ post.description }}
      </p>
    </div>

    <!-- Tags -->
    <div class="flex flex-wrap gap-2 mb-12">
      <UBadge
        v-for="tag in post.tags"
        :key="tag"
        variant="outline"
        class="bg-default"
      >
        {{ tag }}
      </UBadge>
    </div>

    <!-- Post Content -->
    <div class="prose prose-lg dark:prose-invert max-w-none">
      <ContentRenderer :value="post" />
    </div>

    <nav
      v-if="older || newer"
      aria-label="More posts"
      class="mt-16 grid gap-3 border-t border-default pt-8 sm:grid-cols-2"
    >
      <NuxtLink
        v-if="older"
        :to="older.path"
        class="group rounded-md border border-default bg-default p-4 hover:border-primary/50"
      >
        <span class="font-mono text-xs text-dimmed">← older</span>
        <span class="mt-1 block font-semibold text-highlighted group-hover:text-primary">{{ older.title }}</span>
      </NuxtLink>
      <NuxtLink
        v-if="newer"
        :to="newer.path"
        class="group rounded-md border border-default bg-default p-4 text-right hover:border-primary/50 sm:col-start-2"
      >
        <span class="font-mono text-xs text-dimmed">newer →</span>
        <span class="mt-1 block font-semibold text-highlighted group-hover:text-primary">{{ newer.title }}</span>
      </NuxtLink>
    </nav>
    <NuxtLink
      to="/blog"
      class="mt-6 inline-block font-mono text-sm text-primary hover:underline underline-offset-4"
    >all posts →</NuxtLink>
  </article>
</template>

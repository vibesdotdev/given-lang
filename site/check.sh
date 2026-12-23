#!/bin/sh
# Does the built page say what it is, once each, and is the share image there?  sh site/check.sh _site
page="$1/index.html"
bad=0
for tag in '<title>' 'name="description"' 'rel="canonical"' 'property="og:title"' 'property="og:description"' 'property="og:url"' 'property="og:image"' 'property="og:image:alt"' 'name="twitter:card"'; do
  n=$(grep -o "$tag" "$page" | wc -l)
  if [ "$n" -eq 1 ]; then grep -o "<[^<]*$tag[^<]*" "$page" | head -1; else echo "$tag is there $n times, and has to be there once"; bad=1; fi
done
image=$(sed -n 's#.*property="og:image" content="https://vibesdotdev.github.io/given-lang/\([^"]*\)".*#\1#p' "$page")
if [ -n "$image" ] && [ -s "$1/$image" ]; then echo "The share image is there: $image"; else echo "The share image is missing: '$image'"; bad=1; fi
exit $bad

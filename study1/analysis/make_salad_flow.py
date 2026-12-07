"""Generate salad-making workflow figure for paper (horizontal layout)."""
import matplotlib.pyplot as plt
import matplotlib.image as mpimg
from matplotlib.offsetbox import OffsetImage, AnnotationBbox

IMG_DIR = '../images'

def load_img(name, zoom=0.12):
    img = mpimg.imread(f'{IMG_DIR}/{name}')
    return OffsetImage(img, zoom=zoom)

fig, ax = plt.subplots(1, 1, figsize=(16, 5.5))
ax.set_xlim(-1, 17)
ax.set_ylim(-1.5, 4.5)
ax.set_aspect('equal')
ax.axis('off')

# Horizontal layout: left to right (x increasing)
# Two rows for parallel chop, then merge into center row
y_top = 3.0     # tomato row
y_bot = 1.0     # lettuce row
y_mid = 2.0     # center after merge

icon_z = 0.045
knife_z = 0.20

# X positions for each column (left to right)
x_col1 = 1.0    # fresh ingredients
x_col2 = 3.5    # knife/chop
x_col3 = 6.0    # chopped result
x_col4 = 8.5    # combine
x_col5 = 11.0   # plate
x_col6 = 13.5   # deliver

arrow_kw = dict(arrowstyle='->', color='#555555', lw=2.0, mutation_scale=18)

# ============ Step 1 & 2: Chop (parallel) ============

# --- Top row: Tomato ---
ab = AnnotationBbox(load_img('FreshTomato.png', icon_z), (x_col1, y_top), frameon=False)
ax.add_artist(ab)
# Arrow right
ax.annotate('', xy=(x_col2 - 0.7, y_top), xytext=(x_col1 + 0.7, y_top),
            arrowprops=dict(**arrow_kw))
# Knife
ab = AnnotationBbox(load_img('cutboard.png', knife_z), (x_col2, y_top), frameon=False)
ax.add_artist(ab)
# Arrow right
ax.annotate('', xy=(x_col3 - 0.7, y_top), xytext=(x_col2 + 0.7, y_top),
            arrowprops=dict(**arrow_kw))
# Chopped tomato
ab = AnnotationBbox(load_img('ChoppedTomato.png', icon_z), (x_col3, y_top), frameon=False)
ax.add_artist(ab)

# --- Bottom row: Lettuce ---
ab = AnnotationBbox(load_img('FreshLettuce.png', icon_z), (x_col1, y_bot), frameon=False)
ax.add_artist(ab)
# Arrow right
ax.annotate('', xy=(x_col2 - 0.7, y_bot), xytext=(x_col1 + 0.7, y_bot),
            arrowprops=dict(**arrow_kw))
# Knife
ab = AnnotationBbox(load_img('cutboard.png', knife_z), (x_col2, y_bot), frameon=False)
ax.add_artist(ab)
# Arrow right
ax.annotate('', xy=(x_col3 - 0.7, y_bot), xytext=(x_col2 + 0.7, y_bot),
            arrowprops=dict(**arrow_kw))
# Chopped lettuce
ab = AnnotationBbox(load_img('ChoppedLettuce.png', icon_z), (x_col3, y_bot), frameon=False)
ax.add_artist(ab)

# ============ Step 3: Combine ============

# Diagonal merge arrows
ax.annotate('', xy=(x_col4 - 0.6, y_mid + 0.15), xytext=(x_col3 + 0.7, y_top - 0.15),
            arrowprops=dict(**arrow_kw, connectionstyle='arc3,rad=-0.15'))
ax.annotate('', xy=(x_col4 - 0.6, y_mid - 0.15), xytext=(x_col3 + 0.7, y_bot + 0.15),
            arrowprops=dict(**arrow_kw, connectionstyle='arc3,rad=0.15'))

# "+" sign
ax.text((x_col3 + x_col4) / 2, y_mid, '+', ha='center', va='center',
        fontsize=22, fontweight='bold', color='#555555')

# Combined salad (smaller than before)
ab = AnnotationBbox(load_img('ChoppedLettuce-ChoppedTomato.png', icon_z * 0.9), (x_col4, y_mid), frameon=False)
ax.add_artist(ab)

# ============ Step 4: Plate ============

# Arrow right
ax.annotate('', xy=(x_col5 - 0.8, y_mid), xytext=(x_col4 + 0.7, y_mid),
            arrowprops=dict(**arrow_kw))

# Plate
ab = AnnotationBbox(load_img('plate.png', 0.40), (x_col5, y_mid), frameon=False)
ax.add_artist(ab)
# Salad on plate
ab = AnnotationBbox(load_img('ChoppedLettuce-ChoppedTomato.png', icon_z * 0.7), (x_col5, y_mid + 0.05), frameon=False)
ax.add_artist(ab)

# ============ Step 5: Deliver ============

# Arrow right
ax.annotate('', xy=(x_col6 - 0.8, y_mid), xytext=(x_col5 + 0.7, y_mid),
            arrowprops=dict(**arrow_kw))

# Goal
ab = AnnotationBbox(load_img('goal.png', 0.28), (x_col6, y_mid), frameon=False)
ax.add_artist(ab)

# ============ Step number circles ============
def add_step(ax, x, y, num, label):
    circle = plt.Circle((x, y), 0.35, color='#2196F3', zorder=10)
    ax.add_patch(circle)
    ax.text(x, y, str(num), ha='center', va='center', fontsize=18,
            fontweight='bold', color='white', zorder=11)
    ax.text(x, y - 0.58, label, ha='center', va='top', fontsize=16,
            color='#333333', fontstyle='italic')

# Steps below the icons
add_step(ax, x_col2 - 1.2, y_top, 1, 'Chop')
add_step(ax, x_col2 - 1.2, y_bot, 2, 'Chop')
add_step(ax, x_col4, y_mid - 1.2, 3, 'Combine')
add_step(ax, x_col5, y_mid - 1.2, 4, 'Plate')
add_step(ax, x_col6, y_mid - 1.2, 5, 'Deliver')

plt.tight_layout()
plt.savefig('../docs/paper/img/salad_workflow.png', dpi=200, bbox_inches='tight',
            facecolor='white', edgecolor='none')
plt.close()
print("Saved: docs/paper/img/salad_workflow.png")

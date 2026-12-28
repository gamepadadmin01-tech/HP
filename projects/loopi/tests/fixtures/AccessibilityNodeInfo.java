package android.view.accessibility;

public class AccessibilityNodeInfo {
    private final String id,text,description;
    private final AccessibilityNodeInfo[] children;
    private boolean selected;
    private RangeInfo range;
    public AccessibilityNodeInfo(String id,String text,String description,AccessibilityNodeInfo... children) {
        this.id="demo:id/"+id;this.text=text;this.description=description;this.children=children;
    }
    public AccessibilityNodeInfo selected() {selected=true;return this;}
    public AccessibilityNodeInfo progress(int value) {range=new RangeInfo(value);return this;}
    public boolean isSelected(){return selected;}
    public String getViewIdResourceName(){return id;}
    public CharSequence getContentDescription(){return description;}
    public CharSequence getText(){return text;}
    public CharSequence getClassName(){return "Label";}
    public int getChildCount(){return children.length;}
    public AccessibilityNodeInfo getChild(int i){return children[i];}
    public boolean isVisibleToUser(){return true;}
    public boolean isPassword(){return false;}
    public boolean isClickable(){return false;}
    public boolean isEditable(){return false;}
    public boolean isFocused(){return false;}
    public void recycle(){}
    public RangeInfo getRangeInfo(){return range;}
    public static class RangeInfo {
        int value;
        RangeInfo(int p){value=p;}
        public float getMin(){return 0;}
        public float getMax(){return 100;}
        public float getCurrent(){return value;}
    }
}

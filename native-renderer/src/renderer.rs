use crate::terrain as t;
use bytemuck::{Pod,Zeroable};
use glam::{Mat4,Vec3};
use crate::lighting::Lighting;
use std::{collections::{HashMap,HashSet},sync::Arc};
use wgpu::util::DeviceExt;
use winit::window::Window;

#[repr(C)]
#[derive(Clone,Copy,Pod,Zeroable)]
struct Uniform { view_proj:[[f32;4];4],light_view_proj:[[f32;4];4],eye:[f32;4],sun:[f32;4],sun_color:[f32;4],sky:[f32;4],params:[f32;4] }
struct GpuChunk { vertices:wgpu::Buffer, features:Option<(wgpu::Buffer,u32)>, trees:Vec<[f64;5]> }
pub struct Camera {pub x:f64,pub z:f64,pub yaw:f32,pub distance:f32,pub elevation:f32,pub hour:f32}
impl Default for Camera {fn default()->Self{Self{x:950.,z:950.,yaw:0.65,distance:180.,elevation:0.62,hour:15.5}}}
impl Camera {
    pub fn pan(&mut self,dx:f64,dz:f64){self.x=(self.x+dx).clamp(-t::LIMIT,t::LIMIT);self.z=(self.z+dz).clamp(-t::LIMIT,t::LIMIT);}
    pub fn zoom(&mut self,factor:f32){self.distance=(self.distance*factor).clamp(15.,420.);}
    fn pose(&self)->([f64;2],Vec3,Vec3){
        let o=t::origin(self.x,self.z);let r=t::relative(self.x,self.z,o);
        let target=Vec3::new(r[0],t::ground(self.x,self.z) as f32+2.,r[1]);
        let offset=Vec3::new(self.yaw.sin()*self.elevation.cos(),self.elevation.sin(),self.yaw.cos()*self.elevation.cos())*self.distance;
        let mut eye=target+offset;
        eye.y=eye.y.max(t::ground(o[0]+eye.x as f64,o[1]+eye.z as f64) as f32+3.);
        (o,eye,target)
    }
}
pub struct Renderer {
    surface:wgpu::Surface<'static>, device:wgpu::Device,queue:wgpu::Queue,
    config:wgpu::SurfaceConfiguration, pipeline:wgpu::RenderPipeline,
    depth:wgpu::TextureView, uniform:wgpu::Buffer,bind:wgpu::BindGroup,
    shadow:wgpu::TextureView, shadow_pipeline:wgpu::RenderPipeline, shadow_bind:wgpu::BindGroup,
    hdr:wgpu::TextureView, tone_pipeline:wgpu::RenderPipeline, tone_layout:wgpu::BindGroupLayout, tone_bind:wgpu::BindGroup,
    instances:wgpu::Buffer,index:wgpu::Buffer,index_count:u32,tree:wgpu::Buffer,tree_count:u32,
    chunks:HashMap<t::Key,GpuChunk>, desired:Vec<t::Key>, center:Option<t::Key>,
    pub backend:wgpu::Backend,
}
const HDR:wgpu::TextureFormat=wgpu::TextureFormat::Rgba16Float;
const SHADOW:wgpu::TextureFormat=wgpu::TextureFormat::Depth32Float;
const SHADOW_SIZE:u32=2048;
fn target(device:&wgpu::Device,w:u32,h:u32,format:wgpu::TextureFormat,label:&str)->wgpu::TextureView{
    device.create_texture(&wgpu::TextureDescriptor{label:Some(label),size:wgpu::Extent3d{width:w,height:h,depth_or_array_layers:1},mip_level_count:1,sample_count:1,dimension:wgpu::TextureDimension::D2,format,usage:wgpu::TextureUsages::RENDER_ATTACHMENT|wgpu::TextureUsages::TEXTURE_BINDING,view_formats:&[]}).create_view(&Default::default())
}
fn tone_bind(device:&wgpu::Device,layout:&wgpu::BindGroupLayout,hdr:&wgpu::TextureView,uniform:&wgpu::Buffer)->wgpu::BindGroup{
    device.create_bind_group(&wgpu::BindGroupDescriptor{label:Some("HDR tone bind"),layout,entries:&[
        wgpu::BindGroupEntry{binding:0,resource:wgpu::BindingResource::TextureView(hdr)},
        wgpu::BindGroupEntry{binding:1,resource:uniform.as_entire_binding()}]})
}
const DEPTH:wgpu::TextureFormat=wgpu::TextureFormat::Depth24Plus;
const VERTEX_ATTR:[wgpu::VertexAttribute;3]=wgpu::vertex_attr_array![0=>Float32x3,1=>Float32x3,2=>Float32x3];
const INSTANCE_ATTR:[wgpu::VertexAttribute;1]=wgpu::vertex_attr_array![3=>Float32x4];
fn depth(device:&wgpu::Device,w:u32,h:u32)->wgpu::TextureView {
    device.create_texture(&wgpu::TextureDescriptor{label:Some("depth"),size:wgpu::Extent3d{width:w,height:h,depth_or_array_layers:1},
      mip_level_count:1,sample_count:1,dimension:wgpu::TextureDimension::D2,format:DEPTH,
      usage:wgpu::TextureUsages::RENDER_ATTACHMENT,view_formats:&[]}).create_view(&Default::default())
}
impl Renderer{
    pub async fn new(window:Arc<Window>)->Result<Self,String>{
        let size=window.inner_size();
        let instance=wgpu::Instance::default();
        let surface=instance.create_surface(window).map_err(|e|e.to_string())?;
        let adapter=instance.request_adapter(&wgpu::RequestAdapterOptions{power_preference:wgpu::PowerPreference::HighPerformance,compatible_surface:Some(&surface),force_fallback_adapter:false}).await.ok_or("No compatible GPU adapter")?;
        let backend=adapter.get_info().backend;
        let (device,queue)=adapter.request_device(&wgpu::DeviceDescriptor{label:Some("GTP native GPU"),required_features:wgpu::Features::empty(),required_limits:wgpu::Limits::downlevel_defaults().using_resolution(adapter.limits())},None).await.map_err(|e|e.to_string())?;
        let caps=surface.get_capabilities(&adapter);
        let format=caps.formats.iter().copied().find(|f|f.is_srgb()).or_else(||caps.formats.first().copied()).ok_or("No surface formats")?;
        let config=wgpu::SurfaceConfiguration{usage:wgpu::TextureUsages::RENDER_ATTACHMENT,format,width:size.width.max(1),height:size.height.max(1),present_mode:wgpu::PresentMode::Fifo,alpha_mode:*caps.alpha_modes.first().ok_or("No alpha mode")?,view_formats:vec![],desired_maximum_frame_latency:2};
        surface.configure(&device,&config);
        let shader=device.create_shader_module(wgpu::ShaderModuleDescriptor{label:Some("terrain WGSL"),source:wgpu::ShaderSource::Wgsl(include_str!("terrain.wgsl").into())});
        let uniform=device.create_buffer(&wgpu::BufferDescriptor{label:Some("camera"),size:std::mem::size_of::<Uniform>() as u64,usage:wgpu::BufferUsages::UNIFORM|wgpu::BufferUsages::COPY_DST,mapped_at_creation:false});
        let shadow=target(&device,SHADOW_SIZE,SHADOW_SIZE,SHADOW,"sun shadow depth");
        let hdr=target(&device,config.width,config.height,HDR,"linear HDR scene");
        let uniform_entry=wgpu::BindGroupLayoutEntry{binding:0,visibility:wgpu::ShaderStages::VERTEX_FRAGMENT,ty:wgpu::BindingType::Buffer{ty:wgpu::BufferBindingType::Uniform,has_dynamic_offset:false,min_binding_size:None},count:None};
        let shadow_layout=device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor{label:Some("shadow camera layout"),entries:&[uniform_entry]});
        let shadow_bind=device.create_bind_group(&wgpu::BindGroupDescriptor{label:Some("shadow camera bind"),layout:&shadow_layout,entries:&[wgpu::BindGroupEntry{binding:0,resource:uniform.as_entire_binding()}]});
        let shadow_sampler=device.create_sampler(&wgpu::SamplerDescriptor{label:Some("PCF depth comparison"),address_mode_u:wgpu::AddressMode::ClampToEdge,address_mode_v:wgpu::AddressMode::ClampToEdge,compare:Some(wgpu::CompareFunction::LessEqual),..Default::default()});
        let layout=device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor{label:Some("PBR camera and shadow layout"),entries:&[
            uniform_entry,
            wgpu::BindGroupLayoutEntry{binding:1,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Texture{sample_type:wgpu::TextureSampleType::Depth,view_dimension:wgpu::TextureViewDimension::D2,multisampled:false},count:None},
            wgpu::BindGroupLayoutEntry{binding:2,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Comparison),count:None}]});
        let bind=device.create_bind_group(&wgpu::BindGroupDescriptor{label:Some("PBR camera and shadow bind"),layout:&layout,entries:&[
            wgpu::BindGroupEntry{binding:0,resource:uniform.as_entire_binding()},
            wgpu::BindGroupEntry{binding:1,resource:wgpu::BindingResource::TextureView(&shadow)},
            wgpu::BindGroupEntry{binding:2,resource:wgpu::BindingResource::Sampler(&shadow_sampler)}]});
        let buffers=[
            wgpu::VertexBufferLayout{array_stride:std::mem::size_of::<t::Vertex>() as u64,step_mode:wgpu::VertexStepMode::Vertex,attributes:&VERTEX_ATTR},
            wgpu::VertexBufferLayout{array_stride:std::mem::size_of::<t::Instance>() as u64,step_mode:wgpu::VertexStepMode::Instance,attributes:&INSTANCE_ATTR}];
        let pl=device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor{label:Some("PBR pipeline layout"),bind_group_layouts:&[&layout],push_constant_ranges:&[]});
        let pipeline=device.create_render_pipeline(&wgpu::RenderPipelineDescriptor{label:Some("linear HDR PBR"),layout:Some(&pl),
            vertex:wgpu::VertexState{module:&shader,entry_point:"vs_main",buffers:&buffers},
            fragment:Some(wgpu::FragmentState{module:&shader,entry_point:"fs_main",targets:&[Some(wgpu::ColorTargetState{format:HDR,blend:None,write_mask:wgpu::ColorWrites::ALL})]}),
            primitive:wgpu::PrimitiveState{cull_mode:None,..Default::default()},depth_stencil:Some(wgpu::DepthStencilState{format:DEPTH,depth_write_enabled:true,depth_compare:wgpu::CompareFunction::Less,stencil:Default::default(),bias:Default::default()}),
            multisample:Default::default(),multiview:None});
        let spl=device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor{label:Some("shadow layout"),bind_group_layouts:&[&shadow_layout],push_constant_ranges:&[]});
        let shadow_pipeline=device.create_render_pipeline(&wgpu::RenderPipelineDescriptor{label:Some("sun shadow map"),layout:Some(&spl),
            vertex:wgpu::VertexState{module:&shader,entry_point:"vs_shadow",buffers:&buffers},fragment:None,
            primitive:wgpu::PrimitiveState{cull_mode:None,..Default::default()},depth_stencil:Some(wgpu::DepthStencilState{format:SHADOW,depth_write_enabled:true,depth_compare:wgpu::CompareFunction::Less,stencil:Default::default(),bias:wgpu::DepthBiasState{constant:2,slope_scale:1.5,clamp:0.}}),multisample:Default::default(),multiview:None});
        let tone_shader=device.create_shader_module(wgpu::ShaderModuleDescriptor{label:Some("ACES tone mapping"),source:wgpu::ShaderSource::Wgsl(include_str!("tone.wgsl").into())});
        let tone_layout=device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor{label:Some("HDR tone layout"),entries:&[
            wgpu::BindGroupLayoutEntry{binding:0,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Texture{sample_type:wgpu::TextureSampleType::Float{filterable:false},view_dimension:wgpu::TextureViewDimension::D2,multisampled:false},count:None},
            wgpu::BindGroupLayoutEntry{binding:1,visibility:wgpu::ShaderStages::FRAGMENT,ty:wgpu::BindingType::Buffer{ty:wgpu::BufferBindingType::Uniform,has_dynamic_offset:false,min_binding_size:None},count:None}]});
        let tone_bind=tone_bind(&device,&tone_layout,&hdr,&uniform);
        let tpl=device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor{label:Some("tone pipeline layout"),bind_group_layouts:&[&tone_layout],push_constant_ranges:&[]});
        let tone_pipeline=device.create_render_pipeline(&wgpu::RenderPipelineDescriptor{label:Some("HDR to display"),layout:Some(&tpl),
            vertex:wgpu::VertexState{module:&tone_shader,entry_point:"vs_main",buffers:&[]},
            fragment:Some(wgpu::FragmentState{module:&tone_shader,entry_point:"fs_main",targets:&[Some(wgpu::ColorTargetState{format,blend:None,write_mask:wgpu::ColorWrites::ALL})]}),
            primitive:Default::default(),depth_stencil:None,multisample:Default::default(),multiview:None});
        let idx=t::indices();let index=device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("shared terrain indices"),contents:bytemuck::cast_slice(&idx),usage:wgpu::BufferUsages::INDEX});
        let tv=t::tree_mesh();let tree=device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("shared tree mesh"),contents:bytemuck::cast_slice(&tv),usage:wgpu::BufferUsages::VERTEX});
        let instances=device.create_buffer(&wgpu::BufferDescriptor{label:Some("chunk and tree instances"),size:((t::MAX_ACTIVE+t::MAX_TREES)*std::mem::size_of::<t::Instance>()) as u64,usage:wgpu::BufferUsages::VERTEX|wgpu::BufferUsages::COPY_DST,mapped_at_creation:false});
        let depth=depth(&device,config.width,config.height);
        Ok(Self{surface,device,queue,config,pipeline,depth,uniform,bind,shadow,shadow_pipeline,shadow_bind,hdr,tone_pipeline,tone_layout,tone_bind,instances,index,index_count:idx.len() as u32,tree,tree_count:tv.len() as u32,chunks:HashMap::new(),desired:Vec::new(),center:None,backend})
    }
    pub fn resize(&mut self,w:u32,h:u32){
        if w==0||h==0{return;}self.config.width=w;self.config.height=h;
        self.surface.configure(&self.device,&self.config);self.depth=depth(&self.device,w,h);
        self.hdr=target(&self.device,w,h,HDR,"linear HDR scene");
        self.tone_bind=tone_bind(&self.device,&self.tone_layout,&self.hdr,&self.uniform);
    }
    fn stream(&mut self,x:f64,z:f64){
        let key=t::cell(x,z);
        if self.center!=Some(key){
            self.center=Some(key);self.desired=t::plan(x,z);
            let keep:HashSet<_>=self.desired.iter().copied().collect();self.chunks.retain(|k,_|keep.contains(k));
        }
        // Bounded work per frame; distant chunks are regenerated deterministically.
        for key in self.desired.iter().copied().filter(|k|!self.chunks.contains_key(k)).take(3).collect::<Vec<_>>(){
            let c=t::chunk(key);let v=t::mesh(&c);
            let vertices=self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("local chunk vertices"),contents:bytemuck::cast_slice(&v),usage:wgpu::BufferUsages::VERTEX});
            let fv=t::features(&c);
            let features=if fv.is_empty(){None}else{Some((self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor{label:Some("chunk roads, water and buildings"),contents:bytemuck::cast_slice(&fv),usage:wgpu::BufferUsages::VERTEX}),fv.len() as u32))};
            self.chunks.insert(key,GpuChunk{vertices,features,trees:c.trees});
        }
    }
    pub fn render(&mut self,cam:&Camera)->Result<(),wgpu::SurfaceError>{
        let (o,eye,target)=cam.pose();let ex=o[0]+eye.x as f64;let ez=o[1]+eye.z as f64;
        self.stream(ex,ez);
        let view=Mat4::look_at_rh(eye,target,Vec3::Y);
        let proj=Mat4::perspective_rh(48_f32.to_radians(),self.config.width as f32/self.config.height as f32,0.5,1500.);
        let light=Lighting::at(cam.hour);
        let lvp=light.shadow_matrix(target,SHADOW_SIZE);
        let u=Uniform{view_proj:(proj*view).to_cols_array_2d(),light_view_proj:lvp.to_cols_array_2d(),eye:[eye.x,eye.y,eye.z,1.],
            sun:[light.direction.x,light.direction.y,light.direction.z,light.intensity],
            sun_color:[light.color.x,light.color.y,light.color.z,1.],sky:[light.sky.x,light.sky.y,light.sky.z,1.],
            params:[light.exposure,if self.config.format.is_srgb(){0.}else{1.},light.ambient,1./SHADOW_SIZE as f32]};
        self.queue.write_buffer(&self.uniform,0,bytemuck::bytes_of(&u));
        let keys:Vec<_>=self.desired.iter().copied().filter(|k|self.chunks.contains_key(k)).collect();
        let mut instances=Vec::with_capacity(keys.len()+1024);
        for k in &keys{let r=t::relative((k.0*rust_pet::infinite_map::SIZE) as f64,(k.1*rust_pet::infinite_map::SIZE) as f64,o);instances.push(t::Instance{offset_scale:[r[0],0.,r[1],1.]});}
        for k in &keys{
            let x=(k.0*rust_pet::infinite_map::SIZE) as f64;let z=(k.1*rust_pet::infinite_map::SIZE) as f64;
            if (x+64.-ex).hypot(z+64.-ez)>430.{continue;}
            for tree in &self.chunks[k].trees{
                let r=t::relative(x+tree[0],z+tree[2],o);
                instances.push(t::Instance{offset_scale:[r[0],tree[1] as f32,r[1],tree[3] as f32]});
            }
        }
        if !instances.is_empty(){self.queue.write_buffer(&self.instances,0,bytemuck::cast_slice(&instances));}
        let output=self.surface.get_current_texture()?;
        let view=output.texture.create_view(&Default::default());
        let mut enc=self.device.create_command_encoder(&wgpu::CommandEncoderDescriptor{label:Some("GTP frame")});
        let stride=std::mem::size_of::<t::Instance>() as u64;
        // Pass 1: shadow depth; do not bind the depth texture while writing it.
        {
            let mut pass=enc.begin_render_pass(&wgpu::RenderPassDescriptor{label:Some("sun shadow pass"),color_attachments:&[],depth_stencil_attachment:Some(wgpu::RenderPassDepthStencilAttachment{view:&self.shadow,depth_ops:Some(wgpu::Operations{load:wgpu::LoadOp::Clear(1.),store:wgpu::StoreOp::Store}),stencil_ops:None}),occlusion_query_set:None,timestamp_writes:None});
            pass.set_pipeline(&self.shadow_pipeline);pass.set_bind_group(0,&self.shadow_bind,&[]);
            if light.intensity>0.02{
                pass.set_index_buffer(self.index.slice(..),wgpu::IndexFormat::Uint16);
                for (i,k) in keys.iter().enumerate(){
                    let x=(k.0*rust_pet::infinite_map::SIZE) as f64;let z=(k.1*rust_pet::infinite_map::SIZE) as f64;
                    if (x+64.-(o[0]+target.x as f64)).hypot(z+64.-(o[1]+target.z as f64))>460.{continue;}
                    let a=i as u64*stride;
                    pass.set_vertex_buffer(0,self.chunks[k].vertices.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));pass.draw_indexed(0..self.index_count,0,0..1);
                    if let Some((buffer,count))=&self.chunks[k].features{pass.set_vertex_buffer(0,buffer.slice(..));pass.draw(0..*count,0..1);}
                }
                if instances.len()>keys.len(){pass.set_vertex_buffer(0,self.tree.slice(..));pass.set_vertex_buffer(1,self.instances.slice(keys.len() as u64*stride..instances.len() as u64*stride));pass.draw(0..self.tree_count,0..(instances.len()-keys.len()) as u32);}
            }
        }
        // Pass 2: physically based direct light and linear HDR color.
        {
            let mut pass=enc.begin_render_pass(&wgpu::RenderPassDescriptor{label:Some("HDR terrain and trees"),color_attachments:&[Some(wgpu::RenderPassColorAttachment{view:&self.hdr,resolve_target:None,ops:wgpu::Operations{load:wgpu::LoadOp::Clear(wgpu::Color{r:light.sky.x as f64,g:light.sky.y as f64,b:light.sky.z as f64,a:1.}),store:wgpu::StoreOp::Store}})],depth_stencil_attachment:Some(wgpu::RenderPassDepthStencilAttachment{view:&self.depth,depth_ops:Some(wgpu::Operations{load:wgpu::LoadOp::Clear(1.),store:wgpu::StoreOp::Discard}),stencil_ops:None}),occlusion_query_set:None,timestamp_writes:None});
            pass.set_pipeline(&self.pipeline);pass.set_bind_group(0,&self.bind,&[]);
            pass.set_index_buffer(self.index.slice(..),wgpu::IndexFormat::Uint16);
            for (i,k) in keys.iter().enumerate(){
                let a=i as u64*stride;
                pass.set_vertex_buffer(0,self.chunks[k].vertices.slice(..));pass.set_vertex_buffer(1,self.instances.slice(a..a+stride));pass.draw_indexed(0..self.index_count,0,0..1);
                    if let Some((buffer,count))=&self.chunks[k].features{pass.set_vertex_buffer(0,buffer.slice(..));pass.draw(0..*count,0..1);}
            }
            if instances.len()>keys.len(){pass.set_vertex_buffer(0,self.tree.slice(..));pass.set_vertex_buffer(1,self.instances.slice(keys.len() as u64*stride..instances.len() as u64*stride));pass.draw(0..self.tree_count,0..(instances.len()-keys.len()) as u32);}
        }
        // Pass 3: tone map the HDR buffer to the display (SDR swapchain).
        {
            let mut pass=enc.begin_render_pass(&wgpu::RenderPassDescriptor{label:Some("ACES display pass"),color_attachments:&[Some(wgpu::RenderPassColorAttachment{view:&view,resolve_target:None,ops:wgpu::Operations{load:wgpu::LoadOp::Clear(wgpu::Color::BLACK),store:wgpu::StoreOp::Store}})],depth_stencil_attachment:None,occlusion_query_set:None,timestamp_writes:None});
            pass.set_pipeline(&self.tone_pipeline);pass.set_bind_group(0,&self.tone_bind,&[]);pass.draw(0..3,0..1);
        }
        self.queue.submit(Some(enc.finish()));output.present();Ok(())
    }
}
